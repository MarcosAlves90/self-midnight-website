import type {
  EncounterEvent,
  EncounterGrantableActionType,
  EncounterState,
} from "../../encounter-state";
import { applyEncounterEvent } from "../../encounter-state";
import {
  applySessionEvent,
  getSessionActionRestriction,
  type SessionEvent,
  type SessionState,
} from "../../session-state";

export interface ExtraEffortActionRequest {
  participantId: string;
  turnKey: string;
  actionType: EncounterGrantableActionType;
}

export interface ExtraEffortActionResult {
  request: ExtraEffortActionRequest;
  encounter: EncounterState;
  session: SessionState;
  encounterEvent: Extract<EncounterEvent, { type: "grant-action" }>;
  sessionEvent: Extract<SessionEvent, { type: "use-extra-effort" }>;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateRequest(request: ExtraEffortActionRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("extra-effort action request must be an object");
  }
  for (const field of ["participantId", "turnKey", "actionType"] as const) {
    if (!Object.prototype.hasOwnProperty.call(request, field)) {
      throw new Error(
        "extra-effort action request fields must be own properties",
      );
    }
  }
  assertNonEmpty(
    request.participantId,
    "extra-effort action participant id must not be empty",
  );
  assertNonEmpty(
    request.turnKey,
    "extra-effort action turn key must not be empty",
  );
  if (request.actionType !== "standard" && request.actionType !== "move") {
    throw new Error("extra-effort action type is invalid");
  }
}

export function executeExtraEffortAction(
  encounter: EncounterState,
  session: SessionState,
  request: ExtraEffortActionRequest,
): ExtraEffortActionResult {
  validateRequest(request);

  const restriction = getSessionActionRestriction(
    session,
    request.participantId,
  );
  if (restriction === "stunned") {
    throw new Error("stunned participant cannot take any action");
  }
  if (restriction === "dazed") {
    throw new Error("dazed participant cannot gain an extra action");
  }

  const sessionEvent: Extract<SessionEvent, { type: "use-extra-effort" }> = {
    type: "use-extra-effort",
    participantId: request.participantId,
    turnKey: request.turnKey,
    benefit: "action",
  };
  const used = applySessionEvent(session, sessionEvent);

  const encounterEvent: Extract<EncounterEvent, { type: "grant-action" }> = {
    type: "grant-action",
    participantId: request.participantId,
    actionType: request.actionType,
    source: "extra-effort",
  };
  const granted = applyEncounterEvent(encounter, encounterEvent);

  return {
    request,
    session: used.state,
    encounter: granted.state,
    sessionEvent,
    encounterEvent,
  };
}
