import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { isLineOfEffectBlocked } from "@/modules/encounter-state";
import { isEncounterPerceptionBlocked } from "@/modules/encounter-state/domain/encounter-state";
import { isIncapacitatingCondition, isPerceptionDisabledCondition, isUnawareCondition } from "@/modules/session-state/domain/condition-implications";
import {
  evaluateSensoryPath, NORMAL_RANGED_SENSES, selectObservationOrigin,
  type EncounterSense, type SensoryConcealment, type SenseType, type SensoryPath,
} from "@/modules/encounter-state/domain/sensory-observation";
import type { EncounterPosition } from "@/modules/encounter-state/domain/types";
import type { EncounterSensoryProfile } from "@/modules/power-uses/domain/encounter-sensory-profile";
import { protectionCanTakeFreeAction } from "@/modules/power-uses/domain/maintained-protection";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

type Encounter = EncounterDocument & { session: NonNullable<EncounterDocument["session"]> };

type SustainedSource = {
  readonly actorId: string;
  readonly powerId: string;
  readonly rank: number;
  readonly maintainedRound: number;
};
export type PrivateSensoryEffect = SustainedSource & (
  | { readonly kind: "concealment"; readonly concealment: SensoryConcealment }
  | { readonly kind: "remote"; readonly type: SenseType; readonly origin: EncounterPosition }
  | { readonly kind: "illusion"; readonly edition: number; readonly type: SenseType; readonly volumeRank: number; readonly shape: "static" | "active" }
);

export type SensoryTurnBoundary = { participantId: string; round: number };

export function reconcilePrivateSensoryEffects(
  encounter: Encounter, effects: readonly PrivateSensoryEffect[], completedOwnTurn?: SensoryTurnBoundary,
): readonly PrivateSensoryEffect[] {
  if (encounter.status !== "active" || !encounter.state.started) return [];
  const round = encounter.state.round;
  return effects.filter((row) => {
    const current = Object.hasOwn(encounter.state.participants, row.actorId) && encounter.state.participants[row.actorId];
    const completed = encounter.state.completedTurnRoundByParticipant;
    const stored = completed && Object.hasOwn(completed, row.actorId) ? completed[row.actorId] : undefined;
    const last = completedOwnTurn?.participantId === row.actorId ? completedOwnTurn.round : stored;
    return !!current && current.kind !== "object" &&
      Number.isSafeInteger(row.maintainedRound) && row.maintainedRound > 0 &&
      row.maintainedRound <= round && round <= row.maintainedRound + 1 &&
      (last === undefined || last <= row.maintainedRound) &&
      protectionCanTakeFreeAction(encounter.session, row.actorId) &&
      isEncounterDevicePowerAvailable(encounter.state, encounter.session, row.actorId, row.powerId) &&
      !hasSuppressedActivePower(encounter.state.nullifySuppressions, row.actorId, row.powerId);
  });
}

function listedPosition(encounter: Encounter, participantId: string) {
  return Object.hasOwn(encounter.state.participants, participantId) ? encounter.state.participants[participantId].position : undefined;
}

export function encounterSenses(profiles: readonly EncounterSensoryProfile[]): readonly EncounterSense[] {
  const all = [...NORMAL_RANGED_SENSES];
  for (const profile of profiles) {
    if (profile.effect !== "sentidos") continue;
    const sensed = profile.sense;
    const index = all.findIndex(({ id }) => sensed.id === id);
    if (index === -1) all.push(sensed);
    else all[index] = { ...all[index], accurate: all[index].accurate || sensed.accurate,
      ...(sensed.countersIllusion ? { countersIllusion: true } : {}) };
  }
  return all;
}

/** Visibility is calculated only for an authorized query of one confirmed
 * subject. It is not an enumeration of hidden participants or a public mask. */
export function assessEncounterSensoryPath(
  encounter: Encounter, active: readonly PrivateSensoryEffect[], actorId: string, targetId: string,
  sight: EncounterSense, path: SensoryPath,
) {
  const at = listedPosition(encounter, actorId);
  const target = listedPosition(encounter, targetId);
  const live = reconcilePrivateSensoryEffects(encounter, active);
  const remote = live.find((row) => row.actorId === actorId && row.kind === "remote");
  const remoteOrigin = remote?.kind === "remote"
    ? { rank: remote.rank, types: [remote.type], origin: remote.origin } : undefined;
  const origin = selectObservationOrigin(at, sight.type, remoteOrigin);
  if (!origin || !target) return { observation: { state: "unconfirmed" } as const, lineOfEffect: false, remote: false };
  const concealments = live.flatMap((row) => row.actorId === targetId && row.kind === "concealment" ? [row.concealment] : []);
  const lineOfEffect = !isLineOfEffectBlocked(origin, target, encounter.state.lineOfEffectBlockers);
  const disabled = encounter.session.participants[actorId]?.conditions.some(({ conditionId }) =>
    isIncapacitatingCondition(conditionId) || isPerceptionDisabledCondition(conditionId) || isUnawareCondition(conditionId) ||
    conditionId === "adormecido" || conditionId === "asleep" || conditionId === "inconsciente");
  const blocked = isEncounterPerceptionBlocked(encounter.state, actorId, sight.id) ||
    isEncounterPerceptionBlocked(encounter.state, actorId, sight.type);
  if (disabled || blocked)
    return { observation: { state: "unconfirmed" } as const, lineOfEffect, remote: remoteOrigin !== undefined };
  return {
    observation: evaluateSensoryPath(sight, path, concealments),
    lineOfEffect,
    remote: remoteOrigin !== undefined,
  };
}
