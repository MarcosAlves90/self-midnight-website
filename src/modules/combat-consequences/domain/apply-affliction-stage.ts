import { isControlCondition } from "@/modules/extra-effort-uses/domain/deferred-resistance-fatigue";
import type { SavingThrowResolution } from "../../combat-resolution";
import { applySavingThrowConsequence } from "./apply-saving-throw-consequence";
import {
  applySessionEvent,
  settleDeferredResistanceFatigue,
  type ConditionInstance,
  type SessionEvent,
  type SessionState,
} from "../../session-state";
import type { SavingThrowConsequenceResult } from "./types";

export interface AfflictionStage {
  failureDegree: number;
  condition: ConditionInstance;
  additionalConditions?: readonly ConditionInstance[];
}

export interface AfflictionStageResult {
  resolution: SavingThrowResolution;
  stage: AfflictionStage | null;
  state: SessionState;
  event: SessionEvent | null;
  events: readonly SessionEvent[];
  changed: boolean;
}

export interface AfflictionStageOptions {
  cumulative?: boolean;
  forcedFailureDegree?: number;
  resistanceDescriptors?: readonly string[];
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
    if (
      "additionalConditions" in stage &&
      !Object.prototype.hasOwnProperty.call(stage, "additionalConditions")
    ) {
      throw new Error("affliction stage fields must be own properties");
    }
    if (stage.additionalConditions !== undefined) {
      if (!Array.isArray(stage.additionalConditions)) {
        throw new Error("affliction additional conditions must be a list");
      }
      for (const additionalCondition of stage.additionalConditions) {
        validateConditionTarget(additionalCondition, targetId);
      }
    }
  }
}

function validateOptions(options: AfflictionStageOptions): void {
  if (typeof options !== "object" || options === null) {
    throw new Error("affliction stage options must be an object");
  }
  if (options.resistanceDescriptors !== undefined && (
    !Object.prototype.hasOwnProperty.call(options, "resistanceDescriptors") ||
    !Array.isArray(options.resistanceDescriptors) ||
    options.resistanceDescriptors.some((descriptor) => typeof descriptor !== "string")
  )) throw new Error("affliction resistance descriptors must be an own string list");

  if (
    "cumulative" in options &&
    !Object.prototype.hasOwnProperty.call(options, "cumulative")
  ) {
    throw new Error("affliction stage option fields must be own properties");
  }
  if (
    Object.keys(options).some(
      (field) => field !== "cumulative" && field !== "forcedFailureDegree" && field !== "resistanceDescriptors",
    )
  ) {
    throw new Error("affliction stage option fields must be own properties");
  }
  if (
    options.cumulative !== undefined &&
    typeof options.cumulative !== "boolean"
  ) {
    throw new Error("affliction stage cumulative option is invalid");
  }
  if (
    options.forcedFailureDegree !== undefined &&
    (!Number.isInteger(options.forcedFailureDegree) ||
      options.forcedFailureDegree <= 0)
  ) {
    throw new Error("affliction stage forced degree option is invalid");
  }
  if (options.cumulative && options.forcedFailureDegree !== undefined) {
    throw new Error(
      "affliction stage cumulative and forced degree options are incompatible",
    );
  }
}

function selectStage(
  resolution: SavingThrowResolution,
  stages: readonly AfflictionStage[],
  forcedFailureDegree?: number,
): AfflictionStage | null {
  if (resolution.outcome === "resisted") {
    return null;
  }

  const failureDegree =
    forcedFailureDegree ?? Math.abs(resolution.check.degree);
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
  stage: AfflictionStage | null = null,
): AfflictionStageResult {
  return {
    resolution,
    stage,
    state,
    event: null,
    events: [],
    changed: false,
  };
}

function getRelatedConditions(
  state: SessionState,
  targetId: string,
  source: string | undefined,
): readonly ConditionInstance[] {
  if (source === undefined) return [];
  return (
    state.participants[targetId]?.conditions.filter(
      (condition) => condition.source === source,
    ) ?? []
  );
}

function getConditionStage(condition: ConditionInstance): number {
  return condition.stage ?? 1;
}

export function applyAfflictionStage(
  state: SessionState,
  resolution: SavingThrowResolution,
  stages: readonly AfflictionStage[],
  options: AfflictionStageOptions = {},
): AfflictionStageResult {
  validateResolution(resolution);
  validateStages(stages, resolution.request.targetId);
  validateOptions(options);

  const selectedStage = selectStage(
    resolution,
    stages,
    options.forcedFailureDegree,
  );
  if (selectedStage === null) {
    return noOpResult(resolution, state);
  }

  const relatedConditions = getRelatedConditions(
    state,
    resolution.request.targetId,
    selectedStage.condition.source,
  );
  const highestExistingStage = relatedConditions.reduce(
    (highest, condition) => Math.max(highest, getConditionStage(condition)),
    0,
  );
  const cumulativeFailureDegree =
    (options.forcedFailureDegree ?? Math.abs(resolution.check.degree)) + highestExistingStage;
  const stage = options.cumulative
    ? (stages.reduce<AfflictionStage | null>((selected, candidate) => {
        return candidate.failureDegree <= cumulativeFailureDegree &&
          (selected === null ||
            candidate.failureDegree > selected.failureDegree)
          ? candidate
          : selected;
      }, null) ?? selectedStage)
    : selectedStage;
  if (highestExistingStage >= stage.failureDegree) {
    return noOpResult(resolution, state, stage);
  }

  let nextState = state;
  const events: SessionEvent[] = [];
  for (const condition of relatedConditions) {
    const event: SessionEvent = {
      type: "remove-condition",
      participantId: resolution.request.targetId,
      conditionInstanceId: condition.id,
    };
    const removed = applySessionEvent(nextState, event, { replacingAfflictionConditions: true });
    nextState = removed.state;
    if (removed.changed) events.push(event);
  }

  let appliedState = nextState;
  let firstEvent: SessionEvent | null = null;
  let changed = false;
  const members = [stage.condition, ...(stage.additionalConditions ?? [])];
  const { attackerId, effectId, save, difficulty } = resolution.request;
  const captureControl = stage.failureDegree === 3 &&
    options.resistanceDescriptors !== undefined &&
    members.some(({ conditionId }) => isControlCondition(conditionId)) &&
    (save === "fortitude" || save === "vontade");
  for (const member of members) {
    const condition: ConditionInstance = captureControl ? {
      ...member,
      controlAfflictionResistance: {
        groupId: stage.condition.id,
        actorId: attackerId,
        effectId,
        save,
        difficulty: difficulty.value,
        descriptors: options.resistanceDescriptors!,
      },
    } : member;
    const applied: SavingThrowConsequenceResult = applySavingThrowConsequence(
      appliedState,
      resolution,
      { kind: "condition", condition },
    );
    appliedState = applied.state;
    if (firstEvent === null && applied.event !== null) {
      firstEvent = applied.event;
    }
    if (applied.event !== null) events.push(applied.event);
    changed ||= applied.changed;
  }
  return {
    resolution,
    stage,
    state: settleDeferredResistanceFatigue(appliedState, resolution.request.targetId),
    event: firstEvent,
    events,
    changed,
  };
}
