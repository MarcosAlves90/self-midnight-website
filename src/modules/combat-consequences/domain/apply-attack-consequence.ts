import type { AttackResolution } from "../../combat-resolution";
import type { SessionEvent, SessionState } from "../../session-state";
import { applyCombatConsequence } from "./apply-combat-consequence";
import type { AttackConsequence } from "./types";

export interface AttackConsequenceResult {
  resolution: AttackResolution;
  consequence: AttackConsequence;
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

export function validateAttackResolution(resolution: AttackResolution): void {
  if (typeof resolution !== "object" || resolution === null) {
    throw new Error("attack resolution must be an object");
  }
  assertOwnProperties(
    resolution,
    ["request", "outcome", "check"],
    "attack resolution fields must be own properties",
  );
  if (resolution.request === null || typeof resolution.request !== "object") {
    throw new Error("attack resolution request must be an object");
  }
  assertOwnProperties(
    resolution.request,
    ["targetId"],
    "attack request fields must be own properties",
  );
  assertNonEmpty(
    resolution.request.targetId,
    "attack target id must not be empty",
  );
  if (resolution.outcome !== "hit" && resolution.outcome !== "miss") {
    throw new Error("attack outcome is invalid");
  }
}

export function applyAttackConsequence(
  state: SessionState,
  resolution: AttackResolution,
  consequence: AttackConsequence,
): AttackConsequenceResult {
  validateAttackResolution(resolution);
  const applied = applyCombatConsequence(
    state,
    resolution.request.targetId,
    resolution.outcome === "hit",
    consequence,
    "condition participant must match attack target",
  );

  return {
    resolution,
    consequence,
    state: applied.state,
    event: applied.event,
    changed: applied.changed,
  };
}
