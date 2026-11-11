import {
  applySessionEvent,
  type ConditionInstance,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import type { CombatConsequence } from "./types";

export interface CombatConsequenceApplication {
  state: SessionState;
  event: SessionEvent | null;
  changed: boolean;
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

function validateSource(source: unknown): void {
  if (source !== undefined) {
    assertNonEmpty(source, "consequence source must be a non-empty string");
  }
}

function validateConditionTarget(
  condition: ConditionInstance,
  targetId: string,
  targetMessage: string,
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
    throw new Error(targetMessage);
  }
}

function validateConsequence(
  consequence: CombatConsequence,
  targetId: string,
  conditionTargetMessage: string,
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
      if (
        "source" in consequence &&
        !Object.prototype.hasOwnProperty.call(consequence, "source")
      ) {
        throw new Error(
          "saving throw consequence fields must be own properties",
        );
      }
      validateSource(consequence.source);
      return;
    case "condition":
      assertOwnProperties(
        consequence,
        ["condition"],
        "saving throw consequence fields must be own properties",
      );
      validateConditionTarget(
        consequence.condition,
        targetId,
        conditionTargetMessage,
      );
      return;
    default:
      throw new Error("saving throw consequence kind is invalid");
  }
}

function toSessionEvent(
  consequence: CombatConsequence,
  targetId: string,
): SessionEvent {
  switch (consequence.kind) {
    case "condition":
      return { type: "apply-condition", condition: consequence.condition };
    case "damage":
      return consequence.source === undefined
        ? {
            type: "record-damage",
            participantId: targetId,
            amount: consequence.amount,
          }
        : {
            type: "record-damage",
            participantId: targetId,
            amount: consequence.amount,
            source: consequence.source,
          };
    case "fatigue":
      return consequence.source === undefined
        ? {
            type: "record-fatigue",
            participantId: targetId,
            amount: consequence.amount,
          }
        : {
            type: "record-fatigue",
            participantId: targetId,
            amount: consequence.amount,
            source: consequence.source,
          };
  }
}

export function applyCombatConsequence(
  state: SessionState,
  targetId: string,
  shouldApply: boolean,
  consequence: CombatConsequence,
  conditionTargetMessage = "condition participant must match consequence target",
): CombatConsequenceApplication {
  assertNonEmpty(targetId, "participant id must not be empty");
  validateConsequence(consequence, targetId, conditionTargetMessage);

  if (!shouldApply) {
    return { state, event: null, changed: false };
  }

  const event = toSessionEvent(consequence, targetId);
  const applied = applySessionEvent(state, event);
  return { state: applied.state, event, changed: applied.changed };
}
