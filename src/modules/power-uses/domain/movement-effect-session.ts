import { isSessionDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { SessionState } from "@/modules/session-state/domain/types";
import { protectionCanTakeFreeAction } from "./maintained-protection";
import { hasSuppressedActivePower, type NullifySuppression } from "./nullify-suppression-ledger";
import { interruptMaintainedMovement, reconcileMovementEffect, type MaintainedMovement } from "./maintained-movement";

export function updateMovementEffects(
  session: SessionState, participantId: string, project: (effect: MaintainedMovement) => MaintainedMovement,
): SessionState {
  const participant = session.participants[participantId];
  if (!Object.hasOwn(session.participants, participantId) || !participant?.movementEffects?.length) return session;
  const movementEffects = participant.movementEffects.map(project);
  if (movementEffects.every((effect, index) => effect === participant.movementEffects![index])) return session;
  return { ...session, participants: { ...session.participants, [participantId]: { ...participant, movementEffects } } };
}

export function movementEffectSourceAvailable(
  session: SessionState, participantId: string, powerId: string, suppressions?: readonly NullifySuppression[],
) {
  return isSessionDevicePowerAvailable(session, participantId, powerId) &&
    !hasSuppressedActivePower(suppressions, participantId, powerId);
}

export function reconcileSessionMovement(
  session: SessionState,
  options: Readonly<{
    completedOwnTurn?: { participantId: string; round: number };
    startingParticipantId?: string | null;
    currentRound?: number;
    suppressions?: readonly NullifySuppression[];
  }> = {},
): SessionState {
  let next = session;
  for (const [participantId, participant] of Object.entries(session.participants)) {
    if (!participant.movementEffects?.length) continue;
    const canSustain = protectionCanTakeFreeAction(session, participantId);
    const completedOwnRound = options.completedOwnTurn?.participantId === participantId
      ? options.completedOwnTurn.round : undefined;
    next = updateMovementEffects(next, participantId, (effect) => reconcileMovementEffect(effect, {
      completedOwnRound,
      currentRound: options.currentRound,
      canSustain,
      sourceAvailable: movementEffectSourceAvailable(session, participantId, effect.powerId, options.suppressions),
      startingOwnTurn: options.startingParticipantId === participantId,
    }));
  }
  return next;
}

export function interruptSessionMovement(session: SessionState, participantId: string, powerId: string): SessionState {
  return updateMovementEffects(session, participantId, (effect) =>
    effect.powerId === powerId ? interruptMaintainedMovement(effect) : effect);
}
