import {
  applySessionEvent,
  type ConditionInstance,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import type {
  HeroPointRecoverableConditionId,
  HeroPointRecoveryRequest,
  HeroPointRecoveryResult,
} from "./types";

const DIRECTLY_RECOVERABLE_CONDITIONS: readonly HeroPointRecoverableConditionId[] =
  ["tonto", "dazed", "fatigado", "fatigued", "atordoado", "stunned"];

const RECOVERABLE_CONDITIONS: readonly HeroPointRecoverableConditionId[] = [
  ...DIRECTLY_RECOVERABLE_CONDITIONS,
  "exausto",
  "exhausted",
  "abatido",
  "staggered",
];

export function isHeroPointRecoverableConditionId(
  conditionId: string,
): conditionId is HeroPointRecoverableConditionId {
  return RECOVERABLE_CONDITIONS.includes(
    conditionId as HeroPointRecoverableConditionId,
  );
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validateSession(session: SessionState): void {
  if (typeof session !== "object" || session === null) {
    throw new Error("session state must be an object");
  }
  if (
    typeof session.participants !== "object" ||
    session.participants === null
  ) {
    throw new Error("session participants must be an object");
  }
}

function validateRequest(request: HeroPointRecoveryRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("hero point recovery request must be an object");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "participantId") ||
    !Object.prototype.hasOwnProperty.call(request, "conditionInstanceId")
  ) {
    throw new Error(
      "hero point recovery request fields must be own properties",
    );
  }
  assertNonEmpty(
    request.participantId,
    "hero point recovery participant id must not be empty",
  );
  assertNonEmpty(
    request.conditionInstanceId,
    "hero point recovery condition instance id must not be empty",
  );
}

function getRecoverableCondition(
  session: SessionState,
  request: HeroPointRecoveryRequest,
) {
  const participant = session.participants[request.participantId];
  if (participant === undefined) {
    throw new Error("participant must exist");
  }
  if (participant.kind === "object") {
    throw new Error("hero point recovery requires a character participant");
  }
  if (!Array.isArray(participant.conditions)) {
    throw new Error("participant conditions must be a list");
  }

  const condition = participant.conditions.find(
    (candidate) => candidate.id === request.conditionInstanceId,
  );
  if (condition === undefined) {
    throw new Error("condition instance must exist for recovery");
  }
  if (!isHeroPointRecoverableConditionId(condition.conditionId)) {
    throw new Error("hero point recovery condition is not recoverable");
  }

  return condition;
}

export function executeHeroPointRecovery(
  session: SessionState,
  request: HeroPointRecoveryRequest,
): HeroPointRecoveryResult {
  validateSession(session);
  validateRequest(request);
  getRecoverableCondition(session, request);

  const spendEvent: Extract<SessionEvent, { type: "spend-hero-point" }> = {
    type: "spend-hero-point",
    participantId: request.participantId,
    purpose: "recovery",
  };
  const spent = applySessionEvent(session, spendEvent);
  const recoveredCondition = spent.state.participants[
    request.participantId
  ].conditions.find(
    (candidate) => candidate.id === request.conditionInstanceId,
  );

  if (recoveredCondition === undefined) {
    throw new Error("condition instance must exist for recovery");
  }

  const removeEvent: Extract<SessionEvent, { type: "remove-condition" }> = {
    type: "remove-condition",
    participantId: request.participantId,
    conditionInstanceId: request.conditionInstanceId,
  };
  const removed = applySessionEvent(spent.state, removeEvent);

  let replacement: Pick<ConditionInstance, "conditionId" | "label"> | null =
    null;
  if (
    recoveredCondition.conditionId === "exausto" ||
    recoveredCondition.conditionId === "exhausted"
  ) {
    replacement = { conditionId: "fatigado", label: "Fatigado" };
  } else if (recoveredCondition.conditionId === "abatido") {
    replacement = { conditionId: "impedido", label: "Impedido" };
  } else if (recoveredCondition.conditionId === "staggered") {
    replacement = { conditionId: "hindered", label: "Hindered" };
  }

  if (replacement === null) {
    return {
      request,
      mode: "removed",
      recoveredCondition,
      session: removed.state,
      events: [spendEvent, removeEvent],
    };
  }

  const replacementCondition: ConditionInstance = {
    ...recoveredCondition,
    ...replacement,
    components: [...recoveredCondition.components],
  };
  const applyEvent: Extract<SessionEvent, { type: "apply-condition" }> = {
    type: "apply-condition",
    condition: replacementCondition,
  };
  const downgraded = applySessionEvent(removed.state, applyEvent);

  return {
    request,
    mode: "downgraded",
    recoveredCondition,
    replacementCondition,
    session: downgraded.state,
    events: [spendEvent, removeEvent, applyEvent],
  };
}
