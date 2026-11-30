import { checkedAdd } from "@/lib/checked-arithmetic";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import { getFascinateSkillIds, type FascinateChoice } from "@/modules/advantages/domain/fascinate-focus";
import { projectCharacterDefenses } from "@/modules/character-defense";
import { resolveOpposedCheck, type CheckModifier, type D20Roller } from "@/modules/check-resolution";
import { applyEncounterEvent, getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { applySessionEvent, collectTemporaryModifiers, getSessionAwareness, getSessionCheckRestriction, type SessionState } from "@/modules/session-state";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";

type Identity = { type: "fascinate"; participantId: string; expectedVersion: number };
export type FascinateCommand = Identity & (
  | { operation: "start"; targetIds: string[]; skill: FascinateChoice; noImmediateDanger: true }
  | { operation: "maintain"; noImmediateDanger: true }
  | { operation: "stop" }
);
export interface FascinatePerformance {
  id: string; startedRound: number; lastMaintainedRound: number;
  targetIds: readonly string[]; skillId: string; roll: number; modifiers: readonly CheckModifier[];
}
export interface FascinateReceipt {
  participantId: string; round: number; outcome: "started" | "maintained" | "stopped";
  targets: readonly { participantId: string; outcome: "entranced" | "resisted" }[];
}
export const FASCINATE_SOURCE = "advantage:fascinate";
const conditionId = (performance: FascinatePerformance, targetId: string) => `${performance.id}:${targetId}`;
const toTotal = (mods: readonly CheckModifier[]) => mods.reduce((sum, item) => checkedAdd(sum, item.value), 0);
const normalized = (s: string) => s.normalize("NFC").trim().toLocaleLowerCase("pt-BR");

function linked(id: string, sheet: CharacterDocument | undefined, encounter: EncounterState, session: SessionState) {
  const actor = Object.hasOwn(encounter.participants, id) ? encounter.participants[id] : undefined;
  return sheet && actor && actor.kind !== "object" && session.participants[id]?.kind !== "object" &&
    Object.hasOwn(session.participants, id) && actor.characterId === sheet.id &&
    getEncounterParticipantUserId(actor) === sheet.userId;
}

function resistance(
  targetId: string, target: CharacterDocument, session: SessionState,
) {
  const insight = target.skills.find(({ id }) => id === "INTUICAO") ?? INITIAL_SKILLS.find(({ id }) => id === "INTUICAO");
  if (!insight) throw new Error("Intuição indisponível.");
  const insightMods = getCharacterSkillCheckModifiers({
    skill: insight, attributes: target.attributes, session, participantId: targetId,
  });
  const willMods = [
    { label: "Vontade", value: projectCharacterDefenses({
      attributes: target.attributes, defenses: target.defenses, session, participantId: targetId,
    }).vontade.total }, ...collectTemporaryModifiers(session, targetId, "defesa"),
  ];
  return toTotal(willMods) > toTotal(insightMods)
    ? { label: "Vontade", kind: "defesa" as const, modifiers: willMods }
    : { label: "Intuição", kind: "pericia" as const, modifiers: insightMods };
}

export function getActiveFascinateTargets(encounter: EncounterState, session: SessionState, participantId: string): string[] {
  const current = encounter.fascinationByActor?.[participantId];
  return current?.targetIds.filter((id) => session.participants[id]?.conditions.some((condition) =>
    condition.id === conditionId(current, id) && condition.source === FASCINATE_SOURCE)) ?? [];
}

/** Deluxe p.136. One performance, uniform across the group; while maintained, only resistance changes. */
export function executeFascinate(
  encounter: EncounterState, session: SessionState, command: FascinateCommand, performer: CharacterDocument,
  others: ReadonlyMap<string, CharacterDocument>, roll: D20Roller,
): { encounter: EncounterState; session: SessionState } {
  assertEncounterMutationAllowed(encounter);
  const { participantId, operation } = command;
  if (!encounter.started || !linked(participantId, performer, encounter, session))
    throw new Error("Fascinar exige uma ficha vinculada ao encontro em rodadas.");
  const groups = { ...encounter.fascinationByActor };
  const current = groups[participantId];
  const active = getActiveFascinateTargets(encounter, session, participantId);
  if (operation === "stop") {
    if (!current || !active.length) throw new Error("Não há apresentação ativa.");
    for (const id of active) session = applySessionEvent(session, { type: "remove-condition",
      participantId: id, conditionInstanceId: conditionId(current, id) }).state;
    delete groups[participantId];
    return { encounter: { ...encounter, fascinationByActor: groups, lastFascinate: {
      participantId, round: encounter.round, outcome: "stopped", targets: [],
    } }, session };
  }
  if (command.noImmediateDanger !== true || getSessionAwareness(session, participantId) === "unaware")
    throw new Error("Fascinar exige uma apresentação sem perigo imediato.");
  const focuses = performer.advantages.filter((item) => item.advantageId === "fascinar");
  const allowed = focuses.length === 1 ? getFascinateSkillIds(focuses[0], performer.skills) : [];
  const targetIds = operation === "start" ? command.targetIds : active;
  if (!targetIds.length || targetIds.length > 12 || new Set(targetIds).size !== targetIds.length ||
      targetIds.includes(participantId))
    throw new Error("Selecione de um a doze alvos distintos.");
  if (operation === "start" && active.length > 0) throw new Error("Já existe uma apresentação ativa.");
  if (operation === "maintain" && (!current || current.lastMaintainedRound + 1 !== encounter.round ||
      !allowed.includes(current.skillId)))
    throw new Error("Mantenha a apresentação no próximo turno, sem trocar a perícia escolhida.");
  const validResistance = targetIds.map((targetId) => {
    const sheet = others.get(targetId);
    if (!sheet || !linked(targetId, sheet, encounter, session) ||
      (["INT", "PRO", "PRE"] as const).some((ability) => getSessionCheckRestriction(session, targetId, ability) === "automatic-failure") ||
      getSessionAwareness(session, targetId) === "unaware") throw new Error("Todos os alvos precisam perceber a apresentação.");
    return resistance(targetId, sheet, session);
  });
  let skillId = current?.skillId;
  let modifiers = current?.modifiers;
  if (operation === "start") {
    const { skill } = command;
    const expertise = "expertise" in skill ? performer.skills.filter((entry) => entry.parentId === "ESPECIALIDADE" &&
      !entry.isTemplate && entry.specialization && normalized(entry.specialization) === normalized(skill.expertise)) : [];
    const selected = "skillId" in skill ? performer.skills.find(({ id }) => id === skill.skillId)
      ?? INITIAL_SKILLS.find(({ id }) => id === skill.skillId) : expertise.length === 1 ? expertise[0] : undefined;
    if (!selected || !allowed.includes(selected.id)) throw new Error("Escolha uma perícia comprada para Fascinar na ficha.");
    skillId = selected.id;
    modifiers = getCharacterSkillCheckModifiers({
      skill: selected, attributes: performer.attributes, session, participantId,
    });
  }
  if (!modifiers || !skillId) throw new Error("Perícia da apresentação indisponível.");
  const next = applyEncounterEvent(encounter, { type: "spend-action", participantId, actionType: "standard", actionNature: "mental" }, session).state;
  let performance: FascinatePerformance;
  if (operation === "start") {
    performance = {
      id: `fascinate:${command.expectedVersion}:${participantId}`,
      startedRound: encounter.round, lastMaintainedRound: encounter.round,
      targetIds, skillId, modifiers, roll: roll(),
    };
  } else {
    if (!current) throw new Error("Apresentação indisponível.");
    performance = { ...current, lastMaintainedRound: encounter.round, targetIds };
  }
  const outcomes: FascinateReceipt["targets"][number][] = [];
  for (const [index, id] of targetIds.entries()) {
    let first = true;
    const opposed = resolveOpposedCheck({
      first: { label: "Fascinar", kind: "pericia", modifiers },
      second: validResistance[index],
    }, () => {
      if (first) { first = false; return performance.roll; }
      return roll();
    });
    const entranced = opposed.winner === "first";
    const token = conditionId(performance, id);
    session = applySessionEvent(session, { type: "remove-condition", participantId: id, conditionInstanceId: token }).state;
    if (entranced) session = applySessionEvent(session, { type: "apply-condition", condition: {
      id: token, participantId: id, source: FASCINATE_SOURCE, effectSource: performance.id,
      conditionId: "entranced", label: "Fascinado", components: ["condition"],
      duration: { kind: "turns", remaining: 2, anchorParticipantId: participantId },
    } }).state;
    outcomes.push({ participantId: id, outcome: entranced ? "entranced" : "resisted" });
  }
  const affected = outcomes.filter(({ outcome }) => outcome === "entranced").map((item) => item.participantId);
  if (affected.length) groups[participantId] = { ...performance, targetIds: affected };
  else delete groups[participantId];
  return { encounter: { ...next, fascinationByActor: groups, lastFascinate: {
    participantId, round: encounter.round, outcome: operation === "start" ? "started" : "maintained", targets: outcomes,
  } }, session };
}
