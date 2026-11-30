import { applySessionEvent } from "./session-state";
import type { ConditionInstance, SessionEvent, SessionState } from "./types";

export const ASLEEP_CONDITION_IDS = ["adormecido", "asleep"] as const;

export type SessionWakeReason =
  | "hearing-perception"
  | "sudden-movement"
  | "resistance-check";

export interface WakeSessionParticipantRequest {
  participantId: string;
  reason: SessionWakeReason;
  hearingDegrees?: number;
}

export interface WakeSessionParticipantResult {
  request: WakeSessionParticipantRequest;
  woke: boolean;
  session: SessionState;
  events: readonly SessionEvent[];
}

export function isAsleepCondition(conditionId: unknown): boolean {
  return (
    typeof conditionId === "string" &&
    ASLEEP_CONDITION_IDS.includes(
      conditionId as (typeof ASLEEP_CONDITION_IDS)[number],
    )
  );
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertOwnProperties(
  value: object,
  fields: readonly string[],
  message: string,
): void {
  if (
    fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))
  ) {
    throw new Error(message);
  }
}

function validateRequest(request: WakeSessionParticipantRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("sleep wake request must be an object");
  }
  assertOwnProperties(
    request,
    ["participantId", "reason"],
    "sleep wake request fields must be own properties",
  );
  if (
    "hearingDegrees" in request &&
    !Object.prototype.hasOwnProperty.call(request, "hearingDegrees")
  ) {
    throw new Error("sleep wake request fields must be own properties");
  }
  assertNonEmpty(
    request.participantId,
    "sleep wake participant id must not be empty",
  );
  if (
    request.reason !== "hearing-perception" &&
    request.reason !== "sudden-movement" &&
    request.reason !== "resistance-check"
  ) {
    throw new Error("sleep wake reason is invalid");
  }
  if (request.reason === "hearing-perception") {
    if (
      !Number.isInteger(request.hearingDegrees) ||
      (request.hearingDegrees ?? 0) < 3
    ) {
      throw new Error(
        "sleep wake hearing perception requires at least three degrees",
      );
    }
    return;
  }
  if (Object.prototype.hasOwnProperty.call(request, "hearingDegrees")) {
    throw new Error(
      "sleep wake hearing degrees are only valid for hearing perception",
    );
  }
}

function getAsleepConditions(
  session: SessionState,
  participantId: string,
): readonly ConditionInstance[] {
  return (
    session.participants[participantId]?.conditions.filter((condition) =>
      isAsleepCondition(condition.conditionId),
    ) ?? []
  );
}

export function wakeSessionParticipant(
  session: SessionState,
  request: WakeSessionParticipantRequest,
): WakeSessionParticipantResult {
  validateRequest(request);
  if (
    !Object.prototype.hasOwnProperty.call(
      session.participants,
      request.participantId,
    )
  ) {
    throw new Error("sleep wake participant must be a session participant");
  }

  const asleepConditions = getAsleepConditions(session, request.participantId);
  if (asleepConditions.length === 0) {
    return { request, woke: false, session, events: [] };
  }

  let nextSession = session;
  const events: SessionEvent[] = [];
  for (const condition of asleepConditions) {
    const event: SessionEvent = {
      type: "remove-condition",
      participantId: request.participantId,
      conditionInstanceId: condition.id,
    };
    const applied = applySessionEvent(nextSession, event);
    nextSession = applied.state;
    if (applied.changed) {
      events.push(event);
    }
  }

  return { request, woke: events.length > 0, session: nextSession, events };
}

/** Apply only after resolving an incoming effect's actual resistance roll. */
export function wakeAfterEffectResistance(
  session: SessionState,
  participantId: string,
): { session: SessionState; events: readonly SessionEvent[] } {
  if (getAsleepConditions(session, participantId).length === 0) {
    return { session, events: [] };
  }
  return wakeSessionParticipant(session, {
    participantId,
    reason: "resistance-check",
  });
}
