import type { EncounterPosition } from "../../encounter-state";
import type {
  PowerNullifyAreaPowerCheck,
  PowerNullifyAreaTarget,
  PowerNullifyAreaTargetResult,
  PowerNullifyTargetResistanceKind,
} from "./execute-power-nullify";
import type { Power } from "../../powers";

export const CLOUD_AREA_SCHEDULE_VERSION = 1 as const;

export interface CloudAreaElevationFrame {
  originZ: number;
  groundSurface: boolean;
}

export interface CloudAreaSchedule {
  id: string;
  activationRound: number;
  dueTurnKey: string;
  actorId: string;
  power: Power;
  effectId: string;
  target: PowerNullifyAreaTarget;
  origin: EncounterPosition;
  radiusFeet: number;
  elevation?: CloudAreaElevationFrame;
  powerCheck: PowerNullifyAreaPowerCheck;
}

export interface CloudAreaScheduleState {
  version: typeof CLOUD_AREA_SCHEDULE_VERSION;
  pending: readonly CloudAreaSchedule[];
}

export interface CreateCloudAreaSchedulesInput {
  activationRound: number;
  actorId: string;
  power: Power;
  effectId: string;
  targets: readonly PowerNullifyAreaTarget[];
  origin: EncounterPosition;
  radiusFeet: number;
  elevation?: CloudAreaElevationFrame;
  powerCheck: PowerNullifyAreaPowerCheck;
}

export interface CloudAreaResolutionRecord {
  id: string;
  scheduleId: string;
  targetId: string;
  turnKey: string;
  status: "resolved" | "expired";
  selected: boolean;
  elevation?: CloudAreaElevationFrame & { targetZ: number; solidBarrier: boolean };
  outcome: PowerNullifyAreaTargetResult["outcome"];
  targetResistance: number | null;
  targetResistanceKind: PowerNullifyTargetResistanceKind | null;
  counter: {
    winner: "first" | "second";
    firstTotal: number;
    secondTotal: number;
  } | null;
  dodge?: {
    d20: number;
    total: number;
    dc: number;
    outcome: "dodged" | "failed";
    effectRank: number;
    effectiveEffectRank: number;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertNonEmpty(
  value: unknown,
  message: string,
): asserts value is string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertSafeInteger(
  value: unknown,
  message: string,
): asserts value is number {
  if (!Number.isSafeInteger(value)) throw new Error(message);
}

function validateElevation(value: unknown): void {
  if (!isRecord(value) || !Number.isSafeInteger(value.originZ) || typeof value.groundSurface !== "boolean")
    throw new Error("A Nuvem exige uma origem vertical válida e uma opção de superfície.");
}

function validatePosition(
  value: unknown,
  message: string,
): asserts value is EncounterPosition {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 2 ||
    !Object.prototype.hasOwnProperty.call(value, "x") ||
    !Object.prototype.hasOwnProperty.call(value, "y") ||
    !Number.isSafeInteger(value.x) ||
    !Number.isSafeInteger(value.y)
  ) {
    throw new Error(message);
  }
}

function validatePowerCheck(
  value: unknown,
): asserts value is PowerNullifyAreaPowerCheck {
  if (!isRecord(value)) {
    throw new Error("Cloud schedule power check must be an object");
  }
  assertSafeInteger(
    value.d20,
    "Cloud schedule power check d20 must be an integer",
  );
  if (value.d20 < 1 || value.d20 > 20) {
    throw new Error("Cloud schedule power check d20 must be between 1 and 20");
  }
  if (!Array.isArray(value.modifiers)) {
    throw new Error("Cloud schedule power check modifiers must be a list");
  }
  for (const modifier of value.modifiers) {
    if (
      !isRecord(modifier) ||
      typeof modifier.label !== "string" ||
      !Number.isFinite(modifier.value)
    ) {
      throw new Error("Cloud schedule power check modifier is invalid");
    }
  }
  assertSafeInteger(
    value.modifierTotal,
    "Cloud schedule power check modifier total must be an integer",
  );
  assertSafeInteger(
    value.total,
    "Cloud schedule power check total must be an integer",
  );
  if (value.total !== value.d20 + value.modifierTotal) {
    throw new Error("Cloud schedule power check total is inconsistent");
  }
}

function validateTarget(
  value: unknown,
): asserts value is PowerNullifyAreaTarget {
  if (!isRecord(value)) {
    throw new Error("Cloud schedule target must be an object");
  }
  assertNonEmpty(value.targetId, "Cloud schedule target id must not be empty");
  if (value.targetEffect === undefined) return;
  if (!isRecord(value.targetEffect)) {
    throw new Error("Cloud schedule target effect must be an object");
  }
  assertNonEmpty(
    value.targetEffect.effectId,
    "Cloud schedule target effect id must not be empty",
  );
  assertSafeInteger(
    value.targetEffect.effectRank,
    "Cloud schedule target effect rank must be an integer",
  );
  if (!Array.isArray(value.targetEffect.descriptors)) {
    throw new Error("Cloud schedule target descriptors must be a list");
  }
  if (typeof value.targetEffect.innate !== "boolean") {
    throw new Error("Cloud schedule target innate flag must be boolean");
  }
  if (
    value.targetEffect.targetRole !== "user" &&
    value.targetEffect.targetRole !== "subject"
  ) {
    throw new Error("Cloud schedule target role is invalid");
  }
}

function validateCloudAreaSchedule(
  value: unknown,
): asserts value is CloudAreaSchedule {
  if (!isRecord(value)) {
    throw new Error("Cloud schedule entry must be an object");
  }
  assertNonEmpty(value.id, "Cloud schedule id must not be empty");
  assertSafeInteger(
    value.activationRound,
    "Cloud schedule activation round must be an integer",
  );
  if (value.activationRound < 1) {
    throw new Error("Cloud schedule activation round must be positive");
  }
  assertNonEmpty(
    value.dueTurnKey,
    "Cloud schedule due turn key must not be empty",
  );
  validateTarget(value.target);
  if (
    value.dueTurnKey !== `${value.activationRound + 1}:${value.target.targetId}`
  ) {
    throw new Error("Cloud schedule due turn key is not canonical");
  }
  assertNonEmpty(value.actorId, "Cloud schedule actor id must not be empty");
  assertNonEmpty(value.effectId, "Cloud schedule effect id must not be empty");
  if (!isRecord(value.power)) {
    throw new Error("Cloud schedule power must be an object");
  }
  assertNonEmpty(value.power.id, "Cloud schedule power id must not be empty");
  validatePosition(
    value.origin,
    "Cloud schedule origin must be a valid position",
  );
  assertSafeInteger(
    value.radiusFeet,
    "Cloud schedule radius must be an integer",
  );
  if (value.radiusFeet <= 0) {
    throw new Error("Cloud schedule radius must be positive");
  }
  if (value.elevation !== undefined) validateElevation(value.elevation);
  validatePowerCheck(value.powerCheck);
}

function isPowerNullifyAreaOutcome(
  value: unknown,
): value is PowerNullifyAreaTargetResult["outcome"] {
  return (
    value === "unaffected" ||
    value === "not-selected" ||
    value === "not-nullified" ||
    value === "nullified" ||
    value === "randomized"
  );
}

function validateCounter(value: unknown): void {
  if (value === null) return;
  if (!isRecord(value)) {
    throw new Error("Cloud resolution counter must be an object or null");
  }
  if (value.winner !== "first" && value.winner !== "second") {
    throw new Error("Cloud resolution counter winner is invalid");
  }
  assertSafeInteger(
    value.firstTotal,
    "Cloud resolution counter first total must be an integer",
  );
  assertSafeInteger(
    value.secondTotal,
    "Cloud resolution counter second total must be an integer",
  );
}

function validateDodge(value: unknown): void {
  if (value === undefined) return;
  if (!isRecord(value)) {
    throw new Error("Cloud resolution dodge must be an object");
  }
  assertSafeInteger(value.d20, "Cloud resolution dodge d20 must be an integer");
  if (value.d20 < 1 || value.d20 > 20) {
    throw new Error("Cloud resolution dodge d20 must be between 1 and 20");
  }
  assertSafeInteger(
    value.total,
    "Cloud resolution dodge total must be an integer",
  );
  assertSafeInteger(value.dc, "Cloud resolution dodge dc must be an integer");
  if (value.outcome !== "dodged" && value.outcome !== "failed") {
    throw new Error("Cloud resolution dodge outcome is invalid");
  }
  assertSafeInteger(
    value.effectRank,
    "Cloud resolution dodge effect rank must be an integer",
  );
  assertSafeInteger(
    value.effectiveEffectRank,
    "Cloud resolution effective effect rank must be an integer",
  );
}

export function validateCloudAreaResolutionRecord(
  value: unknown,
): asserts value is CloudAreaResolutionRecord {
  if (!isRecord(value)) {
    throw new Error("Cloud resolution record must be an object");
  }
  if (value.elevation !== undefined) {
    validateElevation(value.elevation);
    if (!isRecord(value.elevation) || !Number.isSafeInteger(value.elevation.targetZ) ||
        typeof value.elevation.solidBarrier !== "boolean")
      throw new Error("A resolução elevada de Nuvem exige altura atual e cobertura confirmadas.");
  }
  assertNonEmpty(value.id, "Cloud resolution id must not be empty");
  assertNonEmpty(
    value.scheduleId,
    "Cloud resolution schedule id must not be empty",
  );
  assertNonEmpty(
    value.targetId,
    "Cloud resolution target id must not be empty",
  );
  assertNonEmpty(value.turnKey, "Cloud resolution turn key must not be empty");
  if (value.status !== "resolved" && value.status !== "expired") {
    throw new Error("Cloud resolution status is invalid");
  }
  if (typeof value.selected !== "boolean") {
    throw new Error("Cloud resolution selected flag must be boolean");
  }
  if (!isPowerNullifyAreaOutcome(value.outcome)) {
    throw new Error("Cloud resolution outcome is invalid");
  }
  if (value.targetResistance !== null) {
    assertSafeInteger(
      value.targetResistance,
      "Cloud resolution target resistance must be an integer or null",
    );
  }
  if (
    value.targetResistanceKind !== null &&
    value.targetResistanceKind !== "vontade" &&
    value.targetResistanceKind !== "fortitude" &&
    value.targetResistanceKind !== "effect-rank"
  ) {
    throw new Error("Cloud resolution target resistance kind is invalid");
  }
  validateCounter(value.counter);
  validateDodge(value.dodge);
}

export function validateCloudAreaScheduleState(
  value: unknown,
): asserts value is CloudAreaScheduleState {
  if (!isRecord(value) || value.version !== CLOUD_AREA_SCHEDULE_VERSION) {
    throw new Error("Cloud schedule version is unsupported");
  }
  if (!Array.isArray(value.pending)) {
    throw new Error("Cloud schedule pending entries must be a list");
  }
  const ids = new Set<string>();
  for (const schedule of value.pending) {
    validateCloudAreaSchedule(schedule);
    if (ids.has(schedule.id)) {
      throw new Error("Cloud schedule ids must be unique");
    }
    ids.add(schedule.id);
  }
}

export function createCloudAreaSchedules(
  input: CreateCloudAreaSchedulesInput,
): readonly CloudAreaSchedule[] {
  assertSafeInteger(
    input.activationRound,
    "Cloud activation round must be an integer",
  );
  if (input.activationRound < 1) {
    throw new Error("Cloud activation round must be positive");
  }
  assertNonEmpty(input.actorId, "Cloud actor id must not be empty");
  assertNonEmpty(input.effectId, "Cloud effect id must not be empty");
  if (!isRecord(input.power)) {
    throw new Error("Cloud power must be an object");
  }
  assertNonEmpty(input.power.id, "Cloud power id must not be empty");
  validatePosition(input.origin, "Cloud origin must be a valid position");
  assertSafeInteger(input.radiusFeet, "Cloud radius must be an integer");
  if (input.radiusFeet <= 0) {
    throw new Error("Cloud radius must be positive");
  }
  if (input.elevation !== undefined) validateElevation(input.elevation);
  validatePowerCheck(input.powerCheck);
  if (!Array.isArray(input.targets) || input.targets.length === 0) {
    throw new Error("Cloud schedule targets must not be empty");
  }

  const targetIds = new Set<string>();
  return input.targets.map((target) => {
    validateTarget(target);
    if (targetIds.has(target.targetId)) {
      throw new Error("Cloud schedule target ids must be unique");
    }
    targetIds.add(target.targetId);
    const id = [
      "cloud",
      input.activationRound,
      input.actorId,
      input.power.id,
      input.effectId,
      ...(input.elevation === undefined ? [] : [
        "elevated", input.origin.x, input.origin.y, input.elevation.originZ,
        input.elevation.groundSurface ? "ground" : "open",
      ]),
      target.targetId,
    ].join(":");
    return {
      id,
      activationRound: input.activationRound,
      dueTurnKey: `${input.activationRound + 1}:${target.targetId}`,
      actorId: input.actorId,
      power: input.power,
      effectId: input.effectId,
      target,
      origin: { x: input.origin.x, y: input.origin.y },
      radiusFeet: input.radiusFeet,
      ...(input.elevation === undefined ? {} : { elevation: { ...input.elevation } }),
      powerCheck: {
        d20: input.powerCheck.d20,
        modifiers: [...input.powerCheck.modifiers],
        modifierTotal: input.powerCheck.modifierTotal,
        total: input.powerCheck.total,
      },
    };
  });
}

export function createCloudAreaScheduleState(
  pending: readonly CloudAreaSchedule[] = [],
): CloudAreaScheduleState {
  const state: CloudAreaScheduleState = {
    version: CLOUD_AREA_SCHEDULE_VERSION,
    pending: [...pending],
  };
  validateCloudAreaScheduleState(state);
  return state;
}

export function consumeCloudAreaSchedules(
  state: CloudAreaScheduleState,
  dueTurnKey: string,
): { state: CloudAreaScheduleState; due: readonly CloudAreaSchedule[] } {
  validateCloudAreaScheduleState(state);
  assertNonEmpty(dueTurnKey, "Cloud schedule due turn key must not be empty");
  const due = state.pending.filter(
    (schedule) => schedule.dueTurnKey === dueTurnKey,
  );
  if (due.length === 0) return { state, due: [] };
  return {
    state: createCloudAreaScheduleState(
      state.pending.filter((schedule) => schedule.dueTurnKey !== dueTurnKey),
    ),
    due,
  };
}

export function consumeCloudAreaSchedulesForTurn(
  state: CloudAreaScheduleState,
  dueTurnKey: string,
  currentRound: number,
  availableTargetIds: ReadonlySet<string>,
): { state: CloudAreaScheduleState; due: readonly CloudAreaSchedule[] } {
  validateCloudAreaScheduleState(state);
  assertNonEmpty(dueTurnKey, "Cloud schedule due turn key must not be empty");
  assertSafeInteger(
    currentRound,
    "Cloud schedule current round must be an integer",
  );
  if (currentRound < 1) {
    throw new Error("Cloud schedule current round must be positive");
  }
  const due = state.pending.filter(
    (schedule) =>
      schedule.dueTurnKey === dueTurnKey ||
      (schedule.activationRound + 1 <= currentRound &&
        !availableTargetIds.has(schedule.target.targetId)),
  );
  if (due.length === 0) return { state, due: [] };
  const dueIds = new Set(due.map((schedule) => schedule.id));
  return {
    state: createCloudAreaScheduleState(
      state.pending.filter((schedule) => !dueIds.has(schedule.id)),
    ),
    due,
  };
}

export function createCloudAreaResolutionRecord(
  schedule: CloudAreaSchedule,
  turnKey: string,
  result: PowerNullifyAreaTargetResult,
): CloudAreaResolutionRecord {
  assertNonEmpty(turnKey, "Cloud resolution turn key must not be empty");
  return {
    id: `${schedule.id}:${turnKey}`,
    scheduleId: schedule.id,
    targetId: schedule.target.targetId,
    turnKey,
    status: "resolved",
    selected: result.selected,
    outcome: result.outcome,
    targetResistance: result.targetResistance,
    targetResistanceKind: result.targetResistanceKind,
    counter:
      result.counter === null
        ? null
        : {
            winner: result.counter.winner,
            firstTotal: result.counter.first.total,
            secondTotal: result.counter.second.total,
          },
    ...(result.dodge === undefined
      ? {}
      : {
          dodge: {
            d20: result.dodge.d20,
            total: result.dodge.total,
            dc: result.dodge.dc,
            outcome: result.dodge.outcome,
            effectRank: result.dodge.effectRank,
            effectiveEffectRank: result.dodge.effectiveEffectRank,
          },
        }),
  };
}

export function createExpiredCloudAreaResolutionRecord(
  schedule: CloudAreaSchedule,
  turnKey: string,
): CloudAreaResolutionRecord {
  assertNonEmpty(turnKey, "Cloud resolution turn key must not be empty");
  return {
    id: `${schedule.id}:${turnKey}`,
    scheduleId: schedule.id,
    targetId: schedule.target.targetId,
    turnKey,
    status: "expired",
    selected: false,
    outcome: "not-selected",
    targetResistance: null,
    targetResistanceKind: null,
    counter: null,
  };
}
