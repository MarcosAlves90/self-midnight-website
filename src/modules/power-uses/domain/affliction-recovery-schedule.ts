import type { AfflictionRecoverySaveRequest } from "./execute-power-saving-affliction";

export interface AfflictionRecoverySchedule {
  id: string;
  request: AfflictionRecoverySaveRequest;
}

export interface AfflictionRecoveryScheduleState {
  pending: readonly AfflictionRecoverySchedule[];
}

function assertNonEmpty(
  value: unknown,
  message: string,
): asserts value is string {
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

function validateRequest(request: AfflictionRecoverySaveRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("affliction recovery schedule request must be an object");
  }
  assertOwnProperties(
    request,
    ["power", "actorId", "targetId", "effectId", "modifiers"],
    "affliction recovery schedule request fields must be own properties",
  );
  if (request.power === undefined || typeof request.power !== "object") {
    throw new Error("affliction recovery schedule power must be an object");
  }
  assertNonEmpty(
    request.power.id,
    "affliction recovery schedule power id must not be empty",
  );
  assertNonEmpty(
    request.actorId,
    "affliction recovery schedule actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "affliction recovery schedule target id must not be empty",
  );
  assertNonEmpty(
    request.effectId,
    "affliction recovery schedule effect id must not be empty",
  );
  if (!Array.isArray(request.modifiers)) {
    throw new Error("affliction recovery schedule modifiers must be a list");
  }
}

function getIdentity(request: AfflictionRecoverySaveRequest): string {
  return [
    "affliction-recovery",
    request.power.id,
    request.effectId,
    request.actorId,
    request.targetId,
  ].join(":");
}

export function createAfflictionRecoverySchedule(
  request: AfflictionRecoverySaveRequest,
): AfflictionRecoverySchedule {
  validateRequest(request);
  return {
    id: getIdentity(request),
    request,
  };
}

export function validateAfflictionRecoverySchedule(
  schedule: AfflictionRecoverySchedule,
): void {
  if (typeof schedule !== "object" || schedule === null) {
    throw new Error("affliction recovery schedule must be an object");
  }
  assertOwnProperties(
    schedule,
    ["id", "request"],
    "affliction recovery schedule fields must be own properties",
  );
  assertNonEmpty(
    schedule.id,
    "affliction recovery schedule id must not be empty",
  );
  validateRequest(schedule.request);
  if (schedule.id !== getIdentity(schedule.request)) {
    throw new Error("affliction recovery schedule id does not match request");
  }
}

export function validateAfflictionRecoveryScheduleState(
  state: AfflictionRecoveryScheduleState,
): void {
  if (typeof state !== "object" || state === null) {
    throw new Error("affliction recovery schedule state must be an object");
  }
  assertOwnProperties(
    state,
    ["pending"],
    "affliction recovery schedule state fields must be own properties",
  );
  if (!Array.isArray(state.pending)) {
    throw new Error("affliction recovery schedule pending must be a list");
  }
  const ids = new Set<string>();
  for (const schedule of state.pending) {
    validateAfflictionRecoverySchedule(schedule);
    if (ids.has(schedule.id)) {
      throw new Error("affliction recovery schedule contains duplicate id");
    }
    ids.add(schedule.id);
  }
}

export function enqueueAfflictionRecoverySchedules(
  state: AfflictionRecoveryScheduleState,
  schedules: readonly AfflictionRecoverySchedule[],
): AfflictionRecoveryScheduleState {
  validateAfflictionRecoveryScheduleState(state);
  if (!Array.isArray(schedules)) {
    throw new Error("affliction recovery schedules must be a list");
  }
  schedules.forEach(validateAfflictionRecoverySchedule);

  const pending = [...state.pending];
  for (const schedule of schedules) {
    const existingIndex = pending.findIndex(
      (candidate) => candidate.id === schedule.id,
    );
    if (existingIndex === -1) {
      pending.push(schedule);
    } else {
      pending[existingIndex] = schedule;
    }
  }
  return { pending };
}

export function getAfflictionRecoverySchedulesForTarget(
  state: AfflictionRecoveryScheduleState,
  targetId: string,
): readonly AfflictionRecoverySchedule[] {
  validateAfflictionRecoveryScheduleState(state);
  assertNonEmpty(
    targetId,
    "affliction recovery schedule target id must not be empty",
  );
  return state.pending.filter(
    (schedule) => schedule.request.targetId === targetId,
  );
}

export function removeAfflictionRecoverySchedules(
  state: AfflictionRecoveryScheduleState,
  scheduleIds: readonly string[],
): AfflictionRecoveryScheduleState {
  validateAfflictionRecoveryScheduleState(state);
  if (!Array.isArray(scheduleIds)) {
    throw new Error("affliction recovery schedule ids must be a list");
  }
  const ids = new Set<string>();
  for (const scheduleId of scheduleIds) {
    assertNonEmpty(
      scheduleId,
      "affliction recovery schedule id must not be empty",
    );
    ids.add(scheduleId);
  }
  if (ids.size === 0) return state;
  return {
    pending: state.pending.filter((schedule) => !ids.has(schedule.id)),
  };
}
