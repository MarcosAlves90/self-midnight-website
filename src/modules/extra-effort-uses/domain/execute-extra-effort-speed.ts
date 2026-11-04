import {
  applySessionEvent,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import type {
  ExtraEffortSpeedRequest,
  ExtraEffortSpeedResult,
} from "./types";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateRequest(request: ExtraEffortSpeedRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("extra-effort speed request must be an object");
  }
  for (const field of ["participantId", "turnKey", "currentRank"] as const) {
    if (!Object.prototype.hasOwnProperty.call(request, field)) {
      throw new Error(
        "extra-effort speed request fields must be own properties",
      );
    }
  }
  assertNonEmpty(
    request.participantId,
    "extra-effort speed participant id must not be empty",
  );
  assertNonEmpty(
    request.turnKey,
    "extra-effort speed turn key must not be empty",
  );
  if (
    !Number.isInteger(request.currentRank) ||
    request.currentRank < 0
  ) {
    throw new Error("extra-effort speed rank must be a non-negative integer");
  }
}

export function executeExtraEffortSpeed(
  session: SessionState,
  request: ExtraEffortSpeedRequest,
): ExtraEffortSpeedResult {
  validateRequest(request);

  const event: Extract<SessionEvent, { type: "use-extra-effort" }> = {
    type: "use-extra-effort",
    participantId: request.participantId,
    turnKey: request.turnKey,
    benefit: "speed",
  };
  const used = applySessionEvent(session, event);

  return {
    request,
    currentRank: request.currentRank,
    effectiveRank: request.currentRank + 1,
    expires: "start-of-next-turn",
    session: used.state,
    event,
  };
}
