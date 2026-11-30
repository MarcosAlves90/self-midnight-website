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
import { confirmRetiredSummonRecovery, retireSceneSummon } from "./scene-summon-lifecycle";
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
  order?: SummonOrder;
  retiring?: true;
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
  const history = state.retiredSceneSummons ?? [];
  const archived = history.find((row) => row.token === token);
  // One template represents the same minion for the entire encounter, not
  // one disposable copy per purchased source. A different caster or power
  // cannot circumvent its initiative, injuries or recovery requirement.
  if (history.some((entry) => entry.templateOwnerId === templateSheet.userId &&
      entry.templateId === templateSheet.id && entry.token !== token))
    throw new Error("O capanga já está vinculado a outra fonte de Invocar neste encontro.");
  if (archived && (!archived.canReturn || archived.templateId !== templateSheet.id || archived.templateOwnerId !== templateSheet.userId ||
      archived.casterSheetId !== caster.id || archived.casterOwnerId !== caster.userId))
    throw new Error("O mesmo capanga precisa estar recuperado e vinculado para voltar.");
  if (!archived && history.length >= 32) throw new Error("O encontro atingiu o limite de invocações registradas.");
  const position = findClosestSummonPosition(state, acting.position);
  if (!position) throw new Error("Não há um espaço adjacente livre e confirmado para a invocação.");
  const spent = consumeEncounterAction(state, casterId, "standard", session, undefined, "physical").encounter;
  const { esquiva } = projectCharacterDefenses({ attributes: templateSheet.attributes, defenses: templateSheet.defenses });
  const rank = (id: string) => templateSheet.attributes.find((ability) => ability.id === id)?.value ?? 0;
  const improved = Math.max(0, ...templateSheet.advantages
    .filter((row) => row.advantageId === "iniciativa_aprimorada").map((row) => row.ranks));
  const initiative = archived ?? resolveInitiativeCheck({ id: token, agility: rank("AGI"), dodge: esquiva.total,
    awareness: rank("PRO"), improvedInitiativeRanks: improved }, roll);
  const participant: EncounterParticipant = { id: token, userId: template.ownerId, characterId: approved.id,
    npcCampaignId: campaign.id, label: template.label, initiative: initiative.initiative,
    ...(initiative.initiativeTieBreak ? { initiativeTieBreak: initiative.initiativeTieBreak } : {}), position };
  const participants = { ...spent.participants, [token]: participant };
  const inserted = [...spent.initiativeOrder, token].sort((a, b) => compareInitiativeParticipants(participants[a], participants[b]));
  const source = { casterId, casterSheetId: caster.id, casterOwnerId: caster.userId, powerId, token, rank: bought.rank,
    createdRound: state.round, maintainedRound: state.round };
  let next = applySessionEvent(session, createCharacterEncounterSessionRegistration(token, templateSheet)).state;
  next = { ...next, participants: { ...next.participants, [token]: { ...next.participants[token], heroPoints: 0, damage: archived?.damage ?? 0, fatigue: archived?.fatigue ?? 0 } } };
  next = applySessionEvent(next, { type: "apply-condition", condition: {
    id: token + ":dazed", participantId: token, conditionId: "tonto", label: "Tonto",
    source: "summon", components: ["condition"], duration: { kind: "scene" },
  } }).state;
  return { state: { ...spent, participants, initiativeOrder: inserted,
    actionsByParticipant: { ...spent.actionsByParticipant, [token]: { standard: 0, move: 0, free: 0 } },
    minionParticipantIds: [...(spent.minionParticipantIds ?? []), token],
    sceneSummons: [...(spent.sceneSummons ?? []), source],
    retiredSceneSummons: history.filter((row) => row.token !== token),
    pendingSceneSummonsById: { ...spent.pendingSceneSummonsById, [token]: state.round },
  }, session: next, source };
}

export type SummonOrder = "attack" | "defend" | "stay" | "move";
export type SceneSummonCommand = {
  type: "manage-scene-summon"; participantId: string; powerId: string; expectedVersion: number;
} & (
  { operation: "activate" | "maintain" | "end" } |
  { operation: "order"; task: SummonOrder } |
  { operation: "confirm-recovery"; confirmed: true }
);

export function managePresentSceneSummon(input: {
  state: EncounterState;
  session: SessionState;
  currentVersion: number;
  expectedVersion: number;
  casterId: string;
  powerId: string;
  caster: CharacterDocument;
  action: { kind: "maintain" | "end" } | { kind: "order"; task: SummonOrder };
}): EncounterState {
  const { state, session, casterId, powerId, caster, action } = input;
  assertEncounterMutationAllowed(state);
  const link = state.sceneSummons?.find((row) => row.casterId === casterId && row.powerId === powerId);
  const owner = Object.hasOwn(state.participants, casterId) ? state.participants[casterId] : undefined;
  const minion = link && Object.hasOwn(state.participants, link.token) ? state.participants[link.token] : undefined;
  if (input.currentVersion !== input.expectedVersion || !Number.isSafeInteger(input.currentVersion) ||
      !state.started || state.activeParticipantId !== casterId || !link || link.retiring || !minion?.position ||
      owner?.characterId !== caster.id || getEncounterParticipantUserId(owner) !== caster.userId ||
      link.casterSheetId !== caster.id || link.casterOwnerId !== caster.userId ||
      state.round < link.maintainedRound || state.round > link.maintainedRound + 1)
    throw new Error("A invocação não está disponível no turno do titular.");
  const powers = caster.powers.filter((power) => power.id === powerId);
  const bought = powers.length === 1 ? readSceneControlProfile(powers[0]) : undefined;
  if (bought?.kind !== "summon" || bought.rank !== link.rank || bought.templateId !== minion.characterId ||
      !isEncounterDevicePowerAvailable(state, session, casterId, powerId) ||
      hasSuppressedActivePower(state.nullifySuppressions, casterId, powerId))
    throw new Error("A fonte de Invocar não está mais disponível.");
  if (action.kind === "maintain" && link.maintainedRound === state.round) return state;
  if (action.kind === "order" && !["attack", "defend", "stay", "move"].includes(action.task))
    throw new Error("Ordem do capanga inválida.");
  const encounter = consumeEncounterAction(state, casterId, action.kind === "order" ? "move" : "free", session,
    undefined, "physical").encounter;
  if (action.kind === "end") return encounter;
  const next = action.kind === "order" ? { ...link, order: action.task } : { ...link, maintainedRound: state.round };
  return { ...encounter, sceneSummons: (encounter.sceneSummons ?? []).map((row) => row.casterId === casterId && row.powerId === powerId && row.token === link.token ? next : row) };
}

export function applyPresentOrRetiredSummonCommand(
  state: EncounterState, session: SessionState, currentVersion: number, command: SceneSummonCommand, caster: CharacterDocument,
): { encounter: EncounterState; session: SessionState } {
  if (command.operation === "activate") throw new Error("Invocar exige um modelo confirmado da campanha.");
  if (command.operation === "confirm-recovery") {
    const archived = (state.retiredSceneSummons ?? []).find((row) =>
      row.casterId === command.participantId && row.powerId === command.powerId &&
      row.casterOwnerId === caster.userId && row.casterSheetId === caster.id);
    if (!archived || currentVersion !== command.expectedVersion)
      throw new Error("O encontro ou o capanga mudou.");
    return { encounter: confirmRetiredSummonRecovery(state, archived.token, command.confirmed), session };
  }
  const encounter = managePresentSceneSummon({ state, session, currentVersion, expectedVersion: command.expectedVersion,
    casterId: command.participantId, caster, powerId: command.powerId,
    action: command.operation === "order" ? { kind: "order", task: command.task } : { kind: command.operation },
  });
  if (command.operation !== "end") return { encounter, session };
  const link = encounter.sceneSummons?.find((row) => row.casterId === command.participantId && row.powerId === command.powerId);
  if (!link) throw new Error("A invocação já não está disponível.");
  return retireSceneSummon(encounter, session, link, false);
}
