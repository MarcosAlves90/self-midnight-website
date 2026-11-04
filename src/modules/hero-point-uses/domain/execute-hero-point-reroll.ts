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
  HeroPointRerollRequest,
  HeroPointRerollResult,
} from "./types";

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateRequest(request: HeroPointRerollRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("hero point reroll request must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "participantId") ||
    !Object.prototype.hasOwnProperty.call(request, "previous")
  ) {
    throw new Error(
      "hero point reroll request fields must be own properties",
    );
  }
  assertNonEmpty(
    request.participantId,
    "hero point reroll participant id must not be empty",
  );
  if (typeof request.previous !== "object" || request.previous === null) {
    throw new Error("reroll previous result must be an object");
  }
}

function validateSession(session: SessionState): void {
  if (typeof session !== "object" || session === null) {
    throw new Error("session state must be an object");
  }
  if (typeof session.participants !== "object" || session.participants === null) {
    throw new Error("session participants must be an object");
  }
}

function readD20(roller: D20Roller | undefined): number {
  const d20 =
    roller === undefined ? Math.floor(Math.random() * 20) + 1 : roller();

  if (!Number.isInteger(d20) || d20 < 1 || d20 > 20) {
    throw new Error("d20 must be an integer from 1 to 20");
  }

  return d20;
}

export function executeHeroPointReroll(
  session: SessionState,
  request: HeroPointRerollRequest,
  rollD20?: D20Roller,
): HeroPointRerollResult {
  validateSession(session);
  validateRequest(request);

  const event: Extract<SessionEvent, { type: "spend-hero-point" }> = {
    type: "spend-hero-point",
    participantId: request.participantId,
    purpose: "reroll",
  };
  const spent = applySessionEvent(session, event);
  let rerolledD20 = 0;
  const reroll = rerollCheck({ previous: request.previous }, () => {
    rerolledD20 = readD20(rollD20);
    const improvedD20 = rerolledD20 <= 10 ? rerolledD20 + 10 : rerolledD20;
    return Math.max(request.previous.request.d20, improvedD20);
  });

  return {
    request,
    reroll,
    rerolledD20,
    session: spent.state,
    event,
  };
}
