import type { EncounterEvent, EncounterPosition, EncounterState } from "./types";

export interface MoveBySequence {
  participantId: string;
  round: number;
  from: EncounterPosition;
  intermediate: EncounterPosition;
  maximumFeet: number;
  standardUsed: boolean;
}

function squareOfSegment(from: EncounterPosition, to: EncounterPosition): bigint {
  const x = BigInt(to.x) - BigInt(from.x);
  const y = BigInt(to.y) - BigInt(from.y);
  return x * x + y * y;
}

/** Exact check of sqrt(a) + sqrt(b) <= limit, without distance rounding. */
export function isMoveByDistanceAllowed(
  from: EncounterPosition,
  intermediate: EncounterPosition,
  destination: EncounterPosition,
  maxFeet: number,
): boolean {
  if (!Number.isSafeInteger(maxFeet) || maxFeet < 1) return false;
  const first = squareOfSegment(from, intermediate);
  const second = squareOfSegment(intermediate, destination);
  if (first === BigInt(0) || second === BigInt(0)) return false;
  const limit = BigInt(maxFeet);
  const remaining = limit * limit - first - second;
  return remaining >= BigInt(0) && remaining * remaining >= BigInt(4) * first * second;
}

export function getMoveBySequence(
  state: EncounterState,
  participantId: string,
): MoveBySequence | undefined {
  const sequence = state.moveBySequence;
  return sequence?.participantId === participantId && state.activeParticipantId === participantId &&
    state.round === sequence.round
    ? sequence
    : undefined;
}

export function reconcileMoveBySequence(
  state: EncounterState,
  event: EncounterEvent,
): EncounterState {
  const sequence = state.moveBySequence;
  if (!sequence) return state;
  const position = state.participants[sequence.participantId]?.position;
  if (
    state.activeParticipantId !== sequence.participantId ||
    state.round !== sequence.round ||
    position?.x !== sequence.intermediate.x || position?.y !== sequence.intermediate.y ||
    ("participantId" in event && event.participantId === sequence.participantId &&
      (event.type === "convert-action" ||
        (event.type === "spend-action" && event.actionType === "full")))
  ) {
    const next = { ...state };
    delete next.moveBySequence;
    return next;
  }
  const usedStandard =
    (event.type === "spend-action" && event.participantId === sequence.participantId && event.actionType === "standard") ||
    (event.type === "spend-team-attack" && event.participantIds.includes(sequence.participantId));
  return usedStandard && !sequence.standardUsed
    ? { ...state, moveBySequence: { ...sequence, standardUsed: true } }
    : state;
}
