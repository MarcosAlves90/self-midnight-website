import {
  applyEncounterEvent,
  type EncounterEvent,
  type EncounterState,
} from "../../encounter-state";
import {
  getSessionActionRestriction,
  type SessionState,
} from "../../session-state";

export interface ConvertEncounterActionRequest {
  participantId: string;
  from: "standard";
  to: "move";
}

export interface ConvertEncounterActionResult {
  encounter: EncounterState;
  session: SessionState;
  event: Extract<EncounterEvent, { type: "convert-action" }>;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateRequest(request: ConvertEncounterActionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("encounter action conversion request must be an object");
  }
  for (const field of ["participantId", "from", "to"] as const) {
    if (!Object.prototype.hasOwnProperty.call(request, field)) {
      throw new Error(
        "encounter action conversion request fields must be own properties",
      );
    }
  }
  assertNonEmpty(
    request.participantId,
    "encounter action conversion participant id must not be empty",
  );
  if (request.from !== "standard" || request.to !== "move") {
    throw new Error("encounter action conversion is invalid");
  }
}

export function convertEncounterAction(
  encounter: EncounterState,
  session: SessionState,
  request: ConvertEncounterActionRequest,
): ConvertEncounterActionResult {
  validateRequest(request);
  if (
    getSessionActionRestriction(session, request.participantId) === "stunned"
  ) {
    throw new Error("stunned participant cannot convert an action");
  }

  const event: Extract<EncounterEvent, { type: "convert-action" }> = {
    type: "convert-action",
    participantId: request.participantId,
    from: request.from,
    to: request.to,
  };
  const applied = applyEncounterEvent(encounter, event);

  return { encounter: applied.state, session, event };
}
