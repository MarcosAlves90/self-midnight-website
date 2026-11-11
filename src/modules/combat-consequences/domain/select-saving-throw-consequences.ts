import type { SavingThrowResolution } from "../../combat-resolution";
import type { SavingThrowConsequence } from "./types";

export interface SavingThrowConsequenceRule {
  failureDegree: number;
  consequences: readonly SavingThrowConsequence[];
}

export interface SavingThrowConsequenceSelection {
  resolution: SavingThrowResolution;
  rule: SavingThrowConsequenceRule | null;
  consequences: readonly SavingThrowConsequence[];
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

function validateResolution(resolution: SavingThrowResolution): void {
  if (typeof resolution !== "object" || resolution === null) {
    throw new Error("saving throw resolution must be an object");
  }
  assertOwnProperties(
    resolution,
    ["request", "outcome", "check"],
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
  if (resolution.check === null || typeof resolution.check !== "object") {
    throw new Error("saving throw resolution check must be an object");
  }
  assertOwnProperties(
    resolution.check,
    ["degree"],
    "saving throw check fields must be own properties",
  );
  if (!Number.isInteger(resolution.check.degree)) {
    throw new Error("saving throw degree must be an integer");
  }
  if (
    (resolution.outcome === "failed" && resolution.check.degree >= 0) ||
    (resolution.outcome === "resisted" && resolution.check.degree < 0)
  ) {
    throw new Error("saving throw outcome and degree do not match");
  }
}

export function validateSavingThrowConsequenceRules(
  rules: readonly SavingThrowConsequenceRule[],
): void {
  if (!Array.isArray(rules) || rules.length === 0) {
    throw new Error("saving throw consequence rules must not be empty");
  }

  const failureDegrees = new Set<number>();
  for (const rule of rules) {
    if (typeof rule !== "object" || rule === null) {
      throw new Error("saving throw consequence rule must be an object");
    }
    assertOwnProperties(
      rule,
      ["failureDegree", "consequences"],
      "saving throw consequence rule fields must be own properties",
    );
    if (!Number.isInteger(rule.failureDegree) || rule.failureDegree <= 0) {
      throw new Error(
        "saving throw consequence failure degree must be a positive integer",
      );
    }
    if (failureDegrees.has(rule.failureDegree)) {
      throw new Error(
        "saving throw consequence failure degrees must be unique",
      );
    }
    failureDegrees.add(rule.failureDegree);
    if (!Array.isArray(rule.consequences) || rule.consequences.length === 0) {
      throw new Error("saving throw consequence list must not be empty");
    }
  }
}

export function selectSavingThrowConsequences(
  resolution: SavingThrowResolution,
  rules: readonly SavingThrowConsequenceRule[],
): SavingThrowConsequenceSelection {
  validateResolution(resolution);
  validateSavingThrowConsequenceRules(rules);

  if (resolution.outcome === "resisted") {
    return { resolution, rule: null, consequences: [] };
  }

  const failureDegree = Math.abs(resolution.check.degree);
  const rule = rules.reduce<SavingThrowConsequenceRule | null>(
    (selected, candidate) =>
      candidate.failureDegree <= failureDegree &&
      (selected === null || candidate.failureDegree > selected.failureDegree)
        ? candidate
        : selected,
    null,
  );

  return {
    resolution,
    rule,
    consequences: rule?.consequences ?? [],
  };
}
