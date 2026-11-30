import { checkedAdd } from "@/lib/checked-arithmetic";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import { getDazeSkills, isDazeSkillId, type DazeSkillId } from "@/modules/advantages/domain/daze-focus";
import { projectCharacterDefenses } from "@/modules/character-defense";
import { resolveOpposedCheck, type CheckModifier, type D20Roller } from "@/modules/check-resolution";
import { applyEncounterEvent, getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import {
  applySessionEvent,
  collectTemporaryModifiers,
  getSessionAbilityRankProjection,
  getSessionAwareness,
  getSessionCheckRestriction,
  type SessionState,
} from "@/modules/session-state";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";

export interface DazeCommand {
  type: "daze";
  expectedVersion: number;
  participantId: string;
  targetId: string;
  skillId: DazeSkillId;
  interaction: "understands" | "cannot-understand" | "unaware" | "immune";
}

export interface DazeReceipt {
  actorId: string;
  targetId: string;
  skillId: DazeSkillId;
  round: number;
  outcome: "blocked" | "failed" | "dazed";
  resistance?: "same-skill" | "insight" | "will";
  checkTotal?: number;
  resistanceTotal?: number;
}

function skillModifiers(id: string, sheet: CharacterDocument, session: SessionState, participantId: string) {
  const skill = sheet.skills.find((entry) => entry.id === id)
    ?? INITIAL_SKILLS.find((entry) => entry.id === id);
  if (!skill) throw new Error("Perícia inválida.");
  return getCharacterSkillCheckModifiers({ skill, attributes: sheet.attributes, session, participantId });
}

function sum(modifiers: readonly CheckModifier[]) {
  return modifiers.reduce((result, item) => checkedAdd(result, item.value), 0);
}

/** Deluxe pp. 114, 134: one standard action, target Dazed through actor's next completed turn. */
export function executeDaze(
  encounter: EncounterState,
  session: SessionState,
  command: DazeCommand,
  actor: CharacterDocument,
  target: CharacterDocument,
  roll: D20Roller,
): { encounter: EncounterState; session: SessionState } {
  const { participantId, targetId, skillId, interaction } = command;
  assertEncounterMutationAllowed(encounter);
  if (!encounter.started || encounter.activeParticipantId !== participantId || participantId === targetId)
    throw new Error("Use Atordoar no turno do autor contra outro participante.");
  const matches = (id: string, sheet: CharacterDocument) => {
    const participant = Object.hasOwn(encounter.participants, id) ? encounter.participants[id] : undefined;
    const current = Object.hasOwn(session.participants, id) ? session.participants[id] : undefined;
    return participant && current && participant.kind !== "object" && current.kind !== "object" &&
      participant.characterId === sheet.id && getEncounterParticipantUserId(participant) === sheet.userId;
  };
  if (!matches(participantId, actor) || !matches(targetId, target))
    throw new Error("Atordoar exige fichas vinculadas para autor e alvo.");
  if (!isDazeSkillId(skillId) || !getDazeSkills(actor.advantages).has(skillId))
    throw new Error("Escolha na ficha uma graduação de Atordoar para esta perícia.");
  if (!["understands", "cannot-understand", "unaware", "immune"].includes(interaction))
    throw new Error("Interação inválida.");
  if (getSessionAwareness(session, participantId) === "unaware" ||
      getSessionCheckRestriction(session, participantId, "PRE") === "automatic-failure")
    throw new Error("O autor não pode realizar a interação.");
  const spent = applyEncounterEvent(encounter, {
    type: "spend-action", participantId, actionType: "standard", actionNature: "mental",
  }, session).state;
  const receipt: DazeReceipt = {
    actorId: participantId, targetId, skillId, round: encounter.round, outcome: "blocked",
  };
  if (interaction === "unaware" || interaction === "immune" ||
      getSessionAwareness(session, targetId) === "unaware" ||
      (["INT", "PRO", "PRE"] as const).some(
        (ability) => getSessionCheckRestriction(session, targetId, ability) === "automatic-failure",
      ))
    return { encounter: { ...spent, lastDaze: receipt }, session };

  const will = projectCharacterDefenses({
    attributes: target.attributes, defenses: target.defenses, session, participantId: targetId,
  }).vontade.total;
  const candidates = [
    { id: "same-skill", kind: "pericia", modifiers: skillModifiers(skillId, target, session, targetId) },
    { id: "insight", kind: "pericia", modifiers: skillModifiers("INTUICAO", target, session, targetId) },
    { id: "will", kind: "defesa", modifiers: [
      { label: "Vontade", value: will }, ...collectTemporaryModifiers(session, targetId, "defesa"),
    ] },
  ] as const;
  const resistance = candidates.reduce((best, candidate) =>
    sum(candidate.modifiers) > sum(best.modifiers) ? candidate : best);
  const intelligence = getSessionAbilityRankProjection(session, targetId, "INT");
  const intellect = intelligence.status === "known" ? intelligence.effectiveRank
    : target.attributes.find((attribute) => attribute.id === "INT")?.value ?? 0;
  const result = resolveOpposedCheck({
    first: {
      label: "Atordoar", kind: "pericia",
      modifiers: [
        ...skillModifiers(skillId, actor, session, participantId),
        ...(interaction === "cannot-understand" ? [{ label: "Comunicação", value: -5 }] : []),
        ...(intellect === -5 ? [{ label: "Intelecto do alvo", value: -5 }] : []),
      ],
    },
    second: { label: resistance.id, kind: resistance.kind, modifiers: resistance.modifiers },
  }, roll);
  const won = result.winner === "first";
  const lastDaze: DazeReceipt = {
    ...receipt,
    outcome: won ? "dazed" : "failed",
    resistance: resistance.id,
    checkTotal: result.first.total,
    resistanceTotal: result.second.total,
  };
  if (!won) return { encounter: { ...spent, lastDaze }, session };

  const id = `daze:${command.expectedVersion}:${participantId}:${targetId}`;
  const applied = applySessionEvent(session, {
    type: "apply-condition", condition: {
      id,
      participantId: targetId,
      conditionId: "tonto",
      label: "Tonto",
      components: ["dazed"],
      source: "daze",
      effectSource: id,
      duration: { kind: "turns", remaining: 2, anchorParticipantId: participantId },
    },
  }).state;
  return { encounter: { ...spent, lastDaze }, session: applied };
}
