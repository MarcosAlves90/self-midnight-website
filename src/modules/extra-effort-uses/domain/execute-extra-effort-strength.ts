import {
  applySessionEvent,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import type {
  ExtraEffortStrengthRequest,
  ExtraEffortStrengthResult,
} from "./types";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateRequest(request: ExtraEffortStrengthRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("extra-effort strength request must be an object");
  }
  for (const field of ["participantId", "turnKey", "currentRank"] as const) {
    if (!Object.prototype.hasOwnProperty.call(request, field)) {
      throw new Error(
        "extra-effort strength request fields must be own properties",
      );
    }
  }
  assertNonEmpty(
    request.participantId,
    "extra-effort strength participant id must not be empty",
  );
  assertNonEmpty(
    request.turnKey,
    "extra-effort strength turn key must not be empty",
  );
  if (!Number.isInteger(request.currentRank)) {
    throw new Error("extra-effort strength rank must be an integer");
  }
}

export function executeExtraEffortStrength(
  session: SessionState,
  request: ExtraEffortStrengthRequest,
): ExtraEffortStrengthResult {
  validateRequest(request);

  const event: Extract<SessionEvent, { type: "use-extra-effort" }> = {
    type: "use-extra-effort",
    participantId: request.participantId,
    turnKey: request.turnKey,
    benefit: "strength",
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
