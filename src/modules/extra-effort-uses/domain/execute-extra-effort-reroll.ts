import {
  rerollCheck,
  type D20Roller,
} from "../../check-resolution";
import {
  applySessionEvent,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import type {
  ExtraEffortRerollRequest,
  ExtraEffortRerollResult,
} from "./types";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateRequest(request: ExtraEffortRerollRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("extra-effort reroll request must be an object");
  }
  for (const field of ["participantId", "turnKey", "previous"] as const) {
    if (!Object.prototype.hasOwnProperty.call(request, field)) {
      throw new Error(
        "extra-effort reroll request fields must be own properties",
      );
    }
  }
  assertNonEmpty(
    request.participantId,
    "extra-effort reroll participant id must not be empty",
  );
  assertNonEmpty(
    request.turnKey,
    "extra-effort reroll turn key must not be empty",
  );
}

export function executeExtraEffortReroll(
  session: SessionState,
  request: ExtraEffortRerollRequest,
  rollD20?: D20Roller,
): ExtraEffortRerollResult {
  validateRequest(request);

  const event: Extract<SessionEvent, { type: "use-extra-effort" }> = {
    type: "use-extra-effort",
    participantId: request.participantId,
    turnKey: request.turnKey,
    benefit: "reroll",
  };
  const used = applySessionEvent(session, event);
  let rerolledD20 = 0;
  const reroll = rerollCheck(
    { previous: request.previous },
    () => {
      rerolledD20 =
        rollD20 === undefined
          ? Math.floor(Math.random() * 20) + 1
          : rollD20();
      return rerolledD20;
    },
  );

  return {
    request,
    reroll,
    rerolledD20,
    session: used.state,
    event,
  };
}
