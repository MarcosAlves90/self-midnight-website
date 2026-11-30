import { isEncounterPerceptionBlocked } from "@/modules/encounter-state/domain/encounter-state";
import { isAsleepCondition } from "@/modules/session-state/domain/sleep-condition";
import { isSessionSenseUnavailable } from "@/modules/session-state/domain/session-sense-availability";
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
  if (event.reason === "hearing-perception") {
    const row = session.participants[event.participantId];
    if (row) {
      // Sleep itself allows this waking check. Independent Deaf/Unaware
      // conditions or an existing auditory blocker still prevent hearing.
      const withoutSleep = { ...session, participants: { ...session.participants, [event.participantId]: {
        ...row, conditions: row.conditions.filter(({ conditionId }) => !isAsleepCondition(conditionId)),
      } } };
      if (isSessionSenseUnavailable(withoutSleep, event.participantId, "auditory") ||
          ["auditory", "normal-hearing", "hearing"].some((sense) =>
            isEncounterPerceptionBlocked(encounter, event.participantId, sense)))
        throw new Error("O personagem não consegue ouvir o estímulo nesta cena.");
    }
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
