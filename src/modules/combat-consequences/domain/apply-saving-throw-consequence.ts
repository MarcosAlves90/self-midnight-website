import { applyCombatConsequence } from "./apply-combat-consequence";
import type { SessionEvent, SessionState } from "../../session-state";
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
  if (
    fields.some((field) => !Object.prototype.hasOwnProperty.call(value, field))
  ) {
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

export function applySavingThrowConsequence(
  state: SessionState,
  resolution: SavingThrowResolution,
  consequence: SavingThrowConsequence,
): SavingThrowConsequenceResult {
  validateResolution(resolution);
  const applied = applyCombatConsequence(
    state,
    resolution.request.targetId,
    resolution.outcome === "failed",
    consequence,
    "condition participant must match saving throw target",
  );
  return {
    resolution,
    consequence,
    state: applied.state,
    event: applied.event,
    changed: applied.changed,
  };
}
