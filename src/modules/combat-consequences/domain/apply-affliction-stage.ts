import type { SavingThrowResolution } from "../../combat-resolution";
import { applySavingThrowConsequence } from "./apply-saving-throw-consequence";
import type { ConditionInstance, SessionEvent, SessionState } from "../../session-state";
import type { SavingThrowConsequenceResult } from "./types";

export interface AfflictionStage {
  failureDegree: number;
  condition: ConditionInstance;
}

export interface AfflictionStageResult {
  resolution: SavingThrowResolution;
  stage: AfflictionStage | null;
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

function validateStages(
  stages: readonly AfflictionStage[],
  targetId: string,
): void {
  if (!Array.isArray(stages) || stages.length === 0) {
    throw new Error("affliction stages must not be empty");
  }

  const failureDegrees = new Set<number>();
  for (const stage of stages) {
    if (typeof stage !== "object" || stage === null) {
      throw new Error("affliction stage must be an object");
    }
    assertOwnProperties(
      stage,
      ["failureDegree", "condition"],
      "affliction stage fields must be own properties",
    );
    if (!Number.isInteger(stage.failureDegree) || stage.failureDegree <= 0) {
      throw new Error(
        "affliction stage failure degree must be a positive integer",
      );
    }
    if (failureDegrees.has(stage.failureDegree)) {
      throw new Error("affliction stage failure degrees must be unique");
    }
    failureDegrees.add(stage.failureDegree);
    validateConditionTarget(stage.condition, targetId);
  }
}

function selectStage(
  resolution: SavingThrowResolution,
  stages: readonly AfflictionStage[],
): AfflictionStage | null {
  if (resolution.outcome === "resisted") {
    return null;
  }

  const failureDegree = Math.abs(resolution.check.degree);
  return stages.reduce<AfflictionStage | null>(
    (selected, stage) =>
      stage.failureDegree <= failureDegree &&
      (selected === null || stage.failureDegree > selected.failureDegree)
        ? stage
        : selected,
    null,
  );
}

function noOpResult(
  resolution: SavingThrowResolution,
  state: SessionState,
): AfflictionStageResult {
  return {
    resolution,
    stage: null,
    state,
    event: null,
    changed: false,
  };
}

export function applyAfflictionStage(
  state: SessionState,
  resolution: SavingThrowResolution,
  stages: readonly AfflictionStage[],
): AfflictionStageResult {
  validateResolution(resolution);
  validateStages(stages, resolution.request.targetId);

  const stage = selectStage(resolution, stages);
  if (stage === null) {
    return noOpResult(resolution, state);
  }

  const applied: SavingThrowConsequenceResult = applySavingThrowConsequence(
    state,
    resolution,
    { kind: "condition", condition: stage.condition },
  );
  return {
    resolution,
    stage,
    state: applied.state,
    event: applied.event,
    changed: applied.changed,
  };
}
