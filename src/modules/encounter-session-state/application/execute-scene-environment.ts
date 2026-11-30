import type { CharacterDocument } from "@/lib/types/character";
import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { consumeEncounterAction } from "@/modules/combat-actions/domain/consume-encounter-action";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import {
  getEnvironmentConsequence, isInsideEnvironmentField, segmentTouchesEnvironment,
  type SceneEnvironmentConsequence, type SceneEnvironmentKind, type SceneEnvironmentTier,
} from "@/modules/encounter-state/domain/scene-environment-field";
import type { EncounterPosition } from "@/modules/encounter-state/domain/types";
import { protectionCanTakeFreeAction } from "@/modules/power-uses/domain/maintained-protection";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { readSceneControlProfile } from "@/modules/power-uses/domain/scene-control-profile";
import type { SessionState } from "@/modules/session-state";

export type ActiveSceneEnvironmentField = Readonly<{
  participantId: string;
  powerId: string;
  ownerId: string;
  sheetId: string;
  rank: number;
  mode: SceneEnvironmentKind;
  tier: SceneEnvironmentTier;
  startedVersion: number;
  maintainedRound: number;
}>;

export interface SceneEnvironmentCommand {
  type: "manage-scene-environment";
  participantId: string;
  powerId: string;
  expectedVersion: number;
  operation: "activate" | "maintain" | "end";
}

function sourceAvailable(state: EncounterState, session: SessionState, participantId: string, powerId: string) {
  return protectionCanTakeFreeAction(session, participantId) &&
    isEncounterDevicePowerAvailable(state, session, participantId, powerId) &&
    !hasSuppressedActivePower(state.nullifySuppressions, participantId, powerId);
}

export function reconcileSceneEnvironmentFields(
  state: EncounterState, session: SessionState, completedOwnTurn?: { participantId: string; round: number },
): EncounterState {
  const stored = state.activeSceneEnvironment;
  if (!stored?.length) return state;
  const keep = stored.filter((field) => {
    const caster = Object.hasOwn(state.participants, field.participantId) ? state.participants[field.participantId] : undefined;
    const recordedTurn = Object.hasOwn(state.completedTurnRoundByParticipant ?? {}, field.participantId)
      ? state.completedTurnRoundByParticipant?.[field.participantId] ?? 0 : 0;
    const explicitlyCompleted = completedOwnTurn?.participantId === field.participantId ? completedOwnTurn.round : 0;
    return state.started && !!caster?.position && caster.kind !== "object" &&
      caster.characterId === field.sheetId && getEncounterParticipantUserId(caster) === field.ownerId &&
      session.participants[field.participantId]?.kind === "character" &&
      Number.isSafeInteger(field.maintainedRound) && field.maintainedRound > 0 &&
      field.maintainedRound <= state.round && state.round <= field.maintainedRound + 1 &&
      Math.max(recordedTurn, explicitlyCompleted) <= field.maintainedRound &&
      sourceAvailable(state, session, field.participantId, field.powerId);
  });
  if (keep.length === stored.length) return state;
  const updated = { ...state };
  if (keep.length) updated.activeSceneEnvironment = keep;
  else delete updated.activeSceneEnvironment;
  return updated;
}

/** The center is the current caster, not a point supplied by a caller.
 * This resolver reports typed scene conditions, not a physical attack. */
export function projectEnvironmentAt(
  state: EncounterState, session: SessionState, point: EncounterPosition | undefined,
): readonly SceneEnvironmentConsequence[] {
  const current = reconcileSceneEnvironmentFields(state, session);
  const strongest = new Map<SceneEnvironmentKind, SceneEnvironmentTier>();
  for (const field of current.activeSceneEnvironment ?? []) {
    if (!isInsideEnvironmentField(current.participants[field.participantId].position, point, field.rank)) continue;
    if ((strongest.get(field.mode) ?? 0) < field.tier) strongest.set(field.mode, field.tier);
  }
  return [...strongest.entries()].map(([mode, tier]) => getEnvironmentConsequence(mode, tier));
}

/** Only constrain a segment wholly inside a confirmed movement-impeding
 * field. The planar disk is convex. Partial boundary moves need split paths;
 * do not silently apply the single-speed projection to the entire map. */
export function getEnvironmentSpeedReduction(
  state: EncounterState, session: SessionState, from: EncounterPosition, to: EncounterPosition,
): number {
  const current = reconcileSceneEnvironmentFields(state, session);
  let reduction = 0;
  let mixedTier = 0;
  for (const field of current.activeSceneEnvironment ?? []) {
    const center = current.participants[field.participantId].position;
    if (field.mode !== "impeded-movement") continue;
    if (isInsideEnvironmentField(center, from, field.rank) && isInsideEnvironmentField(center, to, field.rank))
      reduction = Math.max(reduction, field.tier);
    else if (segmentTouchesEnvironment(center, from, to, field.rank))
      mixedTier = Math.max(mixedTier, field.tier);
  }
  if (mixedTier > reduction) throw new Error("O trajeto cruza um campo de movimento impedido. O mestre deve adjudicar os trechos.");
  return reduction;
}

export function executeSceneEnvironment(
  state: EncounterState, session: SessionState, version: number, command: SceneEnvironmentCommand, sheet: CharacterDocument,
): EncounterState {
  assertEncounterMutationAllowed(state);
  const { participantId, powerId, operation } = command;
  const caster = Object.hasOwn(state.participants, participantId) ? state.participants[participantId] : undefined;
  if (version !== command.expectedVersion || !Number.isSafeInteger(version) || version < 1 ||
      !state.started || state.activeParticipantId !== participantId || !caster?.position || caster.kind === "object" ||
      session.participants[participantId]?.kind !== "character" || caster.characterId !== sheet.id ||
      getEncounterParticipantUserId(caster) !== sheet.userId)
    throw new Error("Ambiente exige a ficha vinculada e posicionada no próprio turno.");
  if (operation !== "activate" && operation !== "maintain" && operation !== "end")
    throw new Error("Operação de Ambiente inválida.");
  const current = reconcileSceneEnvironmentFields(state, session);
  const fields = current.activeSceneEnvironment ?? [];
  const previous = fields.find((field) => field.participantId === participantId && field.powerId === powerId);
  const publish = (next: EncounterState, entries: readonly ActiveSceneEnvironmentField[]) => {
    const updated = { ...next };
    if (entries.length) updated.activeSceneEnvironment = entries;
    else delete updated.activeSceneEnvironment;
    return updated;
  };
  const spend = (amount: "free" | "standard") =>
    consumeEncounterAction(current, participantId, amount, session, undefined, "physical").encounter;
  if (operation === "end") {
    if (!previous) throw new Error("O efeito de Ambiente não está ativo.");
    return publish(spend("free"), fields.filter((field) => field !== previous));
  }
  const matching = sheet.powers.filter((power) => power.id === powerId);
  const bought = matching.length === 1 ? readSceneControlProfile(matching[0]) : undefined;
  if (bought?.kind !== "environment" || !sourceAvailable(current, session, participantId, powerId))
    throw new Error("A ficha não tem uma fonte de Ambiente disponível com este perfil.");
  if (operation === "activate" && (previous || fields.length >= 32))
    throw new Error("Esse efeito já está ativo ou o encontro atingiu o limite de campos.");
  if (operation === "maintain" && (!previous || bought.rank !== previous.rank || bought.mode !== previous.mode ||
      bought.tier !== previous.tier)) throw new Error("A fonte não foi mantida ou mudou.");
  if (previous?.maintainedRound === current.round) return current;
  return publish(spend(operation === "activate" ? "standard" : "free"), [
    ...fields.filter((field) => field !== previous),
    { participantId, powerId, ownerId: sheet.userId, sheetId: sheet.id, rank: bought.rank,
      mode: bought.mode, tier: bought.tier, startedVersion: previous?.startedVersion ?? version, maintainedRound: current.round },
  ]);
}
