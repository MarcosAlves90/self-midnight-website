import type { EncounterState } from "../../encounter-state";
import { wakeSessionParticipant, type SessionState } from "../../session-state";

export type WakeSleeperCommand = {
  type: "wake-sleeper";
  participantId: string;
  expectedVersion: number;
} & (
  | { reason: "hearing-perception"; hearingDegrees: number }
  | { reason: "sudden-movement" | "resistance-check" }
);

export function executeWakeSleeper(
  encounter: EncounterState,
  session: SessionState,
  event: WakeSleeperCommand,
): SessionState {
  const target = Object.hasOwn(encounter.participants, event.participantId)
    ? encounter.participants[event.participantId]
    : undefined;
  if (!target || target.kind === "object") {
    throw new Error("Escolha um personagem deste encontro.");
  }
  const result = wakeSessionParticipant(session, {
    participantId: event.participantId,
    reason: event.reason,
    ...(event.reason === "hearing-perception"
      ? { hearingDegrees: event.hearingDegrees }
      : {}),
  });
  if (!result.woke) throw new Error("O personagem não está adormecido.");
  return result.session;
}
