import {
  resolveSavingThrow,
  type SavingThrowRequest,
  type SavingThrowResolution,
} from "../../combat-resolution";
import type { D20Roller } from "../../check-resolution";
import {
  applySessionEvent,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import type {
  ExtraEffortSaveRequest,
  ExtraEffortSaveResult,
} from "./types";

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

function validateRequest(request: ExtraEffortSaveRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("extra-effort save request must be an object");
  }
  assertOwnProperties(
    request,
    ["participantId", "turnKey", "savingThrow"],
    "extra-effort save request fields must be own properties",
  );
  assertNonEmpty(
    request.participantId,
    "extra-effort save participant id must not be empty",
  );
  assertNonEmpty(
    request.turnKey,
    "extra-effort save turn key must not be empty",
  );
  if (typeof request.savingThrow !== "object" || request.savingThrow === null) {
    throw new Error("extra-effort save saving throw must be an object");
  }
  if (request.savingThrow.targetId !== request.participantId) {
    throw new Error(
      "extra-effort save participant must match saving throw target",
    );
  }
}

export function executeExtraEffortSave(
  session: SessionState,
  request: ExtraEffortSaveRequest,
  rollD20?: D20Roller,
): ExtraEffortSaveResult {
  validateRequest(request);

  const event: Extract<SessionEvent, { type: "use-extra-effort" }> = {
    type: "use-extra-effort",
    participantId: request.participantId,
    turnKey: request.turnKey,
    benefit: "save",
  };
  const used = applySessionEvent(session, event);
  const resolution = resolveSavingThrow(request.savingThrow, rollD20);

  return {
    request,
    resolution,
    session: used.state,
    event,
  };
}
