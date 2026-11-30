import type { CharacterDocument } from "@/lib/types/character";
import type { Campaign } from "@/modules/campaigns";
import type { NpcTemplate } from "@/modules/gm-prep/prep";
import type { D20Roller } from "@/modules/check-resolution";
import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { consumeEncounterAction } from "@/modules/combat-actions/domain/consume-encounter-action";
import { projectCharacterDefenses } from "@/modules/character-defense";
import { getEncounterParticipantUserId, isLineOfEffectBlocked, type EncounterState } from "@/modules/encounter-state";
import { isValidEncounterPosition } from "@/modules/encounter-state/domain/area-geometry";
import { compareInitiativeParticipants, resolveInitiativeCheck } from "@/modules/encounter-state/domain/initiative";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import type { EncounterParticipant, EncounterPosition } from "@/modules/encounter-state/domain/types";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { readSceneControlProfile } from "@/modules/power-uses/domain/scene-control-profile";
import { applySessionEvent, type SessionState } from "@/modules/session-state";
import { approveSummonTemplate } from "./approve-summon-template";
import { createCharacterEncounterSessionRegistration } from "./create-encounter-session";

export interface SceneSummonSource {
  casterId: string;
  casterSheetId: string;
  casterOwnerId: string;
  powerId: string;
  token: string;
  rank: number;
  createdRound: number;
  maintainedRound: number;
}

const nearby = [
  [0, -5], [5, 0], [0, 5], [-5, 0], [5, -5], [5, 5], [-5, 5], [-5, -5],
] as const;

export function findClosestSummonPosition(state: EncounterState, origin: EncounterPosition): EncounterPosition | undefined {
  const occupied = Object.values(state.participants).flatMap((p) => p.position ? [p.position] : []);
  for (const [dx, dy] of nearby) {
    const position = { x: origin.x + dx, y: origin.y + dy };
    if (isValidEncounterPosition(position) &&
        !occupied.some((point) => point.x === position.x && point.y === position.y) &&
        !isLineOfEffectBlocked(origin, position, state.lineOfEffectBlockers)) return position;
  }
}

/** The GM, campaign and both sheet bindings come from the authorized caller.
 * Invoking never edits the existing sheet or campaign roster. */
export function startSceneSummon(input: {
  state: EncounterState;
  session: SessionState;
  currentVersion: number;
  expectedVersion: number;
  casterId: string;
  powerId: string;
  gmId: string;
  caster: CharacterDocument;
  template: NpcTemplate;
  templateSheet: CharacterDocument;
  campaign: Campaign;
  roll: D20Roller;
}): { state: EncounterState; session: SessionState; source: SceneSummonSource } {
  const { state, session, currentVersion, expectedVersion, casterId, powerId, caster, gmId, template, templateSheet, campaign, roll } = input;
  assertEncounterMutationAllowed(state);
  const acting = Object.hasOwn(state.participants, casterId) ? state.participants[casterId] : undefined;
  if (currentVersion !== expectedVersion || !Number.isSafeInteger(currentVersion) || currentVersion < 1 ||
      !state.started || state.activeParticipantId !== casterId || !acting?.position || acting.kind === "object" ||
      acting.characterId !== caster.id || getEncounterParticipantUserId(acting) !== caster.userId ||
      session.participants[casterId]?.kind !== "character")
    throw new Error("Invocar exige a ficha vinculada, posicionada no próprio turno.");
  const matches = caster.powers.filter((power) => power.id === powerId);
  const bought = matches.length === 1 ? readSceneControlProfile(matches[0]) : undefined;
  if (bought?.kind !== "summon" || bought.templateId !== templateSheet.id ||
      !isEncounterDevicePowerAvailable(state, session, casterId, powerId) ||
      hasSuppressedActivePower(state.nullifySuppressions, casterId, powerId))
    throw new Error("A fonte de Invocar ou o modelo escolhido não está disponível.");
  if (Object.values(state.participants).some((participant) =>
    participant.characterId === templateSheet.id && getEncounterParticipantUserId(participant) === templateSheet.userId))
    throw new Error("Essa ficha já tem um participante no encontro.");
  const approved = approveSummonTemplate({ rank: bought.rank, gmId, campaign, template, sheet: templateSheet });
  const token = "scene-summon:" + encodeURIComponent(casterId) + ":" + encodeURIComponent(powerId);
  if (Object.hasOwn(state.participants, token) || Object.hasOwn(session.participants, token) ||
      state.sceneSummons?.some((effect) => effect.casterId === casterId && effect.powerId === powerId) ||
      (state.sceneSummons?.length ?? 0) >= 16)
    throw new Error("Esta invocação já está em uso ou o encontro atingiu o limite de capangas.");
  const position = findClosestSummonPosition(state, acting.position);
  if (!position) throw new Error("Não há um espaço adjacente livre e confirmado para a invocação.");
  const spent = consumeEncounterAction(state, casterId, "standard", session, undefined, "physical").encounter;
  const { esquiva } = projectCharacterDefenses({ attributes: templateSheet.attributes, defenses: templateSheet.defenses });
  const rank = (id: string) => templateSheet.attributes.find((ability) => ability.id === id)?.value ?? 0;
  const improved = Math.max(0, ...templateSheet.advantages
    .filter((row) => row.advantageId === "iniciativa_aprimorada").map((row) => row.ranks));
  const initiative = resolveInitiativeCheck({ id: token, agility: rank("AGI"), dodge: esquiva.total,
    awareness: rank("PRO"), improvedInitiativeRanks: improved }, roll);
  const participant: EncounterParticipant = { id: token, userId: template.ownerId, characterId: approved.id,
    npcCampaignId: campaign.id, label: template.label, initiative: initiative.initiative,
    initiativeTieBreak: initiative.initiativeTieBreak, position };
  const participants = { ...spent.participants, [token]: participant };
  const inserted = [...spent.initiativeOrder, token].sort((a, b) => compareInitiativeParticipants(participants[a], participants[b]));
  const source = { casterId, casterSheetId: caster.id, casterOwnerId: caster.userId, powerId, token, rank: bought.rank,
    createdRound: state.round, maintainedRound: state.round };
  let next = applySessionEvent(session, createCharacterEncounterSessionRegistration(token, templateSheet)).state;
  next = { ...next, participants: { ...next.participants, [token]: { ...next.participants[token], heroPoints: 0 } } };
  next = applySessionEvent(next, { type: "apply-condition", condition: {
    id: token + ":dazed", participantId: token, conditionId: "tonto", label: "Tonto",
    source: "summon", components: ["condition"], duration: { kind: "scene" },
  } }).state;
  return { state: { ...spent, participants, initiativeOrder: inserted,
    actionsByParticipant: { ...spent.actionsByParticipant, [token]: { standard: 0, move: 0, free: 0 } },
    minionParticipantIds: [...(spent.minionParticipantIds ?? []), token],
    sceneSummons: [...(spent.sceneSummons ?? []), source],
    pendingSceneSummonsById: { ...spent.pendingSceneSummonsById, [token]: state.round },
  }, session: next, source };
}
