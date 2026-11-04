import {
  validatePowerHomingMultiTargetAfflictionRequest,
  type PowerHomingMultiTargetAfflictionRequest,
} from "./execute-power-attack-homing-multi-target-affliction";
import {
  getHomingLockBreakOccurrences,
  matchesHomingLockBreakOccurrence,
  type HomingLockBreakObservation,
} from "./homing-lock";
import { getHomingScheduleOccurrenceId } from "./homing-occurrence";

export interface HomingMultiTargetAfflictionSchedule {
  id: string;
  occurrenceId?: string;
  groupId?: string;
  request: PowerHomingMultiTargetAfflictionRequest;
  targetId: string;
  dueTurnKey: string;
}

export interface HomingMultiTargetAfflictionScheduleState {
  pending: readonly HomingMultiTargetAfflictionSchedule[];
}

export interface HomingMultiTargetAfflictionScheduleConsumption {
  due: readonly HomingMultiTargetAfflictionSchedule[];
  state: HomingMultiTargetAfflictionScheduleState;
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

function validateTurnKey(turnKey: string): void {
  const match = /^(\d+):(.+)$/.exec(turnKey);
  if (match === null || Number(match[1]) <= 0) {
    throw new Error(
      "homing multi-target affliction due turn key must be round:participant",
    );
  }
  assertNonEmpty(
    match[2],
    "homing multi-target affliction due turn participant must not be empty",
  );
}

function getScheduleOccurrenceIdentity(
  schedule: HomingMultiTargetAfflictionSchedule,
): string {
  return schedule.occurrenceId ?? schedule.id;
}

function getDefaultId(
  request: PowerHomingMultiTargetAfflictionRequest,
  targetId: string,
): string {
  const first = request.uses[0].use.use;
  return [
    "homing-multi-target-affliction",
    first.power.id,
    first.rule.effectId,
    first.actorId,
    targetId,
  ].join(":");
}

export function validateHomingMultiTargetAfflictionSchedule(
  schedule: HomingMultiTargetAfflictionSchedule,
): void {
  if (typeof schedule !== "object" || schedule === null) {
    throw new Error(
      "homing multi-target affliction schedule must be an object",
    );
  }
  assertOwnProperties(
    schedule,
    ["id", "request", "targetId", "dueTurnKey"],
    "homing multi-target affliction schedule fields must be own properties",
  );
  assertNonEmpty(
    schedule.id,
    "homing multi-target affliction schedule id must not be empty",
  );
  if (Object.prototype.hasOwnProperty.call(schedule, "occurrenceId")) {
    assertNonEmpty(
      schedule.occurrenceId,
      "homing multi-target affliction schedule occurrence id must not be empty",
    );
  }
  if (Object.prototype.hasOwnProperty.call(schedule, "groupId")) {
    assertNonEmpty(
      schedule.groupId,
      "homing multi-target affliction schedule group id must not be empty",
    );
  }
  validatePowerHomingMultiTargetAfflictionRequest(schedule.request);
  assertNonEmpty(
    schedule.targetId,
    "homing multi-target affliction schedule target id must not be empty",
  );
  if (
    !schedule.request.uses.some(
      (entry) => entry.use.use.targetId === schedule.targetId,
    )
  ) {
    throw new Error(
      "homing multi-target affliction schedule target must be pending",
    );
  }
  assertNonEmpty(
    schedule.dueTurnKey,
    "homing multi-target affliction due turn key must not be empty",
  );
  validateTurnKey(schedule.dueTurnKey);
  if (schedule.dueTurnKey !== schedule.request.nextTurnKey) {
    throw new Error(
      "homing multi-target affliction due turn key must match request",
    );
  }
}

export function createHomingMultiTargetAfflictionSchedule(
  request: PowerHomingMultiTargetAfflictionRequest,
  targetId: string,
  id?: string,
  occurrenceId?: string,
  groupId?: string,
): HomingMultiTargetAfflictionSchedule {
  const scheduleId = id ?? getDefaultId(request, targetId);
  const schedule: HomingMultiTargetAfflictionSchedule = {
    id: scheduleId,
    occurrenceId:
      occurrenceId ??
      getHomingScheduleOccurrenceId(scheduleId, request.nextTurnKey),
    request,
    targetId,
    dueTurnKey: request.nextTurnKey,
  };
  if (groupId !== undefined) {
    schedule.groupId = groupId;
  }
  validateHomingMultiTargetAfflictionSchedule(schedule);
  return schedule;
}

export function validateHomingMultiTargetAfflictionScheduleState(
  state: HomingMultiTargetAfflictionScheduleState,
): void {
  if (typeof state !== "object" || state === null) {
    throw new Error(
      "homing multi-target affliction schedule state must be an object",
    );
  }
  assertOwnProperties(
    state,
    ["pending"],
    "homing multi-target affliction schedule state fields must be own properties",
  );
  if (!Array.isArray(state.pending)) {
    throw new Error(
      "homing multi-target affliction schedule pending must be a list",
    );
  }
  const occurrences = new Set<string>();
  for (const schedule of state.pending) {
    validateHomingMultiTargetAfflictionSchedule(schedule);
    const occurrenceId = getScheduleOccurrenceIdentity(schedule);
    if (occurrences.has(occurrenceId)) {
      throw new Error(
        "homing multi-target affliction schedule occurrences must be unique",
      );
    }
    occurrences.add(occurrenceId);
  }
}

export function enqueueHomingMultiTargetAfflictionSchedules(
  state: HomingMultiTargetAfflictionScheduleState,
  schedules: readonly HomingMultiTargetAfflictionSchedule[],
): HomingMultiTargetAfflictionScheduleState {
  validateHomingMultiTargetAfflictionScheduleState(state);
  if (!Array.isArray(schedules)) {
    throw new Error("homing multi-target affliction schedules must be a list");
  }
  for (const schedule of schedules) {
    validateHomingMultiTargetAfflictionSchedule(schedule);
  }

  const pending = [...state.pending];
  for (const schedule of schedules) {
    const occurrenceId = getScheduleOccurrenceIdentity(schedule);
    const existingIndex = pending.findIndex(
      (candidate) => getScheduleOccurrenceIdentity(candidate) === occurrenceId,
    );
    if (existingIndex === -1) {
      pending.push(schedule);
    } else {
      pending[existingIndex] = schedule;
    }
  }
  return { pending };
}

export function consumeHomingMultiTargetAfflictionSchedules(
  state: HomingMultiTargetAfflictionScheduleState,
  dueTurnKey: string,
): HomingMultiTargetAfflictionScheduleConsumption {
  validateHomingMultiTargetAfflictionScheduleState(state);
  assertNonEmpty(
    dueTurnKey,
    "homing multi-target affliction due turn key must not be empty",
  );
  const due: HomingMultiTargetAfflictionSchedule[] = [];
  const pending = state.pending.filter((schedule) => {
    if (schedule.dueTurnKey !== dueTurnKey) return true;
    due.push(schedule);
    return false;
  });
  return { due, state: { pending } };
}

export function breakHomingMultiTargetAfflictionSchedules(
  state: HomingMultiTargetAfflictionScheduleState,
  observation: HomingLockBreakObservation,
): HomingMultiTargetAfflictionScheduleState {
  validateHomingMultiTargetAfflictionScheduleState(state);
  const occurrences = getHomingLockBreakOccurrences(observation, "affliction");
  if (occurrences.length === 0) return state;
  const pending = state.pending.filter(
    (schedule) =>
      !occurrences.some((occurrence) =>
        matchesHomingLockBreakOccurrence(
          occurrence,
          schedule.id,
          schedule.occurrenceId ?? schedule.id,
          schedule.groupId,
        ),
      ),
  );
  return pending.length === state.pending.length ? state : { pending };
}
