import {
  applySessionEvent,
  type ConditionInstance,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import type { SavingThrowResolution } from "../../combat-resolution";
import type {
  SavingThrowConsequence,
  SavingThrowConsequenceResult,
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
  if (fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))) {
    throw new Error(message);
  }
}

function validateResolution(resolution: SavingThrowResolution): void {
  if (typeof resolution !== "object" || resolution === null) {
    throw new Error("saving throw resolution must be an object");
  }
  assertOwnProperties(
    resolution,
    ["request", "outcome"],
    "saving throw resolution fields must be own properties",
  );
  if (resolution.request === null || typeof resolution.request !== "object") {
    throw new Error("saving throw resolution request must be an object");
  }
  assertOwnProperties(
    resolution.request,
    ["targetId"],
    "saving throw request fields must be own properties",
  );
  assertNonEmpty(
    resolution.request.targetId,
    "saving throw target id must not be empty",
  );
  if (resolution.outcome !== "resisted" && resolution.outcome !== "failed") {
    throw new Error("saving throw outcome is invalid");
  }
}

function validateSource(source: unknown): void {
  if (source !== undefined) {
    assertNonEmpty(source, "consequence source must be a non-empty string");
  }
}

function validateConditionTarget(
  condition: ConditionInstance,
  targetId: string,
): void {
  if (typeof condition !== "object" || condition === null) {
    throw new Error("condition consequence must be an object");
  }
  assertOwnProperties(
    condition,
    ["id", "participantId", "conditionId", "label", "components"],
    "condition consequence fields must be own properties",
  );
  if (condition.participantId !== targetId) {
    throw new Error("condition participant must match saving throw target");
  }
}

function validateConsequence(
  consequence: SavingThrowConsequence,
  targetId: string,
): void {
  if (typeof consequence !== "object" || consequence === null) {
    throw new Error("saving throw consequence must be an object");
  }
  assertOwnProperties(
    consequence,
    ["kind"],
    "saving throw consequence fields must be own properties",
  );

  switch (consequence.kind) {
    case "damage":
    case "fatigue":
      assertOwnProperties(
        consequence,
        ["amount"],
        "saving throw consequence fields must be own properties",
      );
      if (!Number.isInteger(consequence.amount) || consequence.amount <= 0) {
        throw new Error("consequence amount must be a positive integer");
      }
      if ("source" in consequence && !Object.prototype.hasOwnProperty.call(consequence, "source")) {
        throw new Error("saving throw consequence fields must be own properties");
      }
      validateSource(consequence.source);
      return;
    case "condition":
      assertOwnProperties(
        consequence,
        ["condition"],
        "saving throw consequence fields must be own properties",
      );
      validateConditionTarget(consequence.condition, targetId);
      return;
    default:
      throw new Error("saving throw consequence kind is invalid");
  }
}

function toSessionEvent(
  consequence: SavingThrowConsequence,
  targetId: string,
): SessionEvent {
  switch (consequence.kind) {
    case "condition":
      return { type: "apply-condition", condition: consequence.condition };
    case "damage":
      return consequence.source === undefined
        ? { type: "record-damage", participantId: targetId, amount: consequence.amount }
        : {
            type: "record-damage",
            participantId: targetId,
            amount: consequence.amount,
            source: consequence.source,
          };
    case "fatigue":
      return consequence.source === undefined
        ? { type: "record-fatigue", participantId: targetId, amount: consequence.amount }
        : {
            type: "record-fatigue",
            participantId: targetId,
            amount: consequence.amount,
            source: consequence.source,
          };
  }
}

export function applySavingThrowConsequence(
  state: SessionState,
  resolution: SavingThrowResolution,
  consequence: SavingThrowConsequence,
): SavingThrowConsequenceResult {
  validateResolution(resolution);
  validateConsequence(consequence, resolution.request.targetId);

  if (resolution.outcome === "resisted") {
    return {
      resolution,
      consequence,
      state,
      event: null,
      changed: false,
    };
  }

  const event = toSessionEvent(consequence, resolution.request.targetId);
  const applied = applySessionEvent(state, event);
  return {
    resolution,
    consequence,
    state: applied.state,
    event,
    changed: applied.changed,
  };
}
