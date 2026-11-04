import {
  validatePowerHomingMultiTargetDamageResistanceRequest,
  type PowerHomingMultiTargetDamageResistanceRequest,
} from "./execute-power-attack-homing-multi-target-damage";
import {
  getHomingLockBreakOccurrences,
  matchesHomingLockBreakOccurrence,
  type HomingLockBreakObservation,
} from "./homing-lock";
import { getHomingScheduleOccurrenceId } from "./homing-occurrence";

export interface HomingMultiTargetDamageSchedule {
  id: string;
  occurrenceId?: string;
  groupId?: string;
  request: PowerHomingMultiTargetDamageResistanceRequest;
  targetId: string;
  dueTurnKey: string;
}

export interface HomingMultiTargetDamageScheduleState {
  pending: readonly HomingMultiTargetDamageSchedule[];
}

export interface HomingMultiTargetDamageScheduleConsumption {
  due: readonly HomingMultiTargetDamageSchedule[];
  state: HomingMultiTargetDamageScheduleState;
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
      "homing multi-target damage due turn key must be round:participant",
    );
  }
  assertNonEmpty(
    match[2],
    "homing multi-target damage due turn participant must not be empty",
  );
}

function getScheduleOccurrenceIdentity(
  schedule: HomingMultiTargetDamageSchedule,
): string {
  return schedule.occurrenceId ?? schedule.id;
}

function getDefaultId(
  request: PowerHomingMultiTargetDamageResistanceRequest,
  targetId: string,
): string {
  const first = request.uses[0].use.use;
  return [
    "homing-multi-target-damage",
    first.power.id,
    first.rule.effectId,
    first.actorId,
    targetId,
  ].join(":");
}

export function validateHomingMultiTargetDamageSchedule(
  schedule: HomingMultiTargetDamageSchedule,
): void {
  if (typeof schedule !== "object" || schedule === null) {
    throw new Error("homing multi-target damage schedule must be an object");
  }
  assertOwnProperties(
    schedule,
    ["id", "request", "targetId", "dueTurnKey"],
    "homing multi-target damage schedule fields must be own properties",
  );
  assertNonEmpty(
    schedule.id,
    "homing multi-target damage schedule id must not be empty",
  );
  if (Object.prototype.hasOwnProperty.call(schedule, "occurrenceId")) {
    assertNonEmpty(
      schedule.occurrenceId,
      "homing multi-target damage schedule occurrence id must not be empty",
    );
  }
  if (Object.prototype.hasOwnProperty.call(schedule, "groupId")) {
    assertNonEmpty(
      schedule.groupId,
      "homing multi-target damage schedule group id must not be empty",
    );
  }
  validatePowerHomingMultiTargetDamageResistanceRequest(schedule.request);
  assertNonEmpty(
    schedule.targetId,
    "homing multi-target damage schedule target id must not be empty",
  );
  if (
    !schedule.request.uses.some(
      (entry) => entry.use.use.targetId === schedule.targetId,
    )
  ) {
    throw new Error(
      "homing multi-target damage schedule target must be pending",
    );
  }
  assertNonEmpty(
    schedule.dueTurnKey,
    "homing multi-target damage due turn key must not be empty",
  );
  validateTurnKey(schedule.dueTurnKey);
  if (schedule.dueTurnKey !== schedule.request.nextTurnKey) {
    throw new Error(
      "homing multi-target damage due turn key must match request",
    );
  }
}

export function createHomingMultiTargetDamageSchedule(
  request: PowerHomingMultiTargetDamageResistanceRequest,
  targetId: string,
  id?: string,
  occurrenceId?: string,
  groupId?: string,
): HomingMultiTargetDamageSchedule {
  const scheduleId = id ?? getDefaultId(request, targetId);
  const schedule: HomingMultiTargetDamageSchedule = {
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
  validateHomingMultiTargetDamageSchedule(schedule);
  return schedule;
}

export function validateHomingMultiTargetDamageScheduleState(
  state: HomingMultiTargetDamageScheduleState,
): void {
  if (typeof state !== "object" || state === null) {
    throw new Error(
      "homing multi-target damage schedule state must be an object",
    );
  }
  assertOwnProperties(
    state,
    ["pending"],
    "homing multi-target damage schedule state fields must be own properties",
  );
  if (!Array.isArray(state.pending)) {
    throw new Error(
      "homing multi-target damage schedule pending must be a list",
    );
  }
  const occurrences = new Set<string>();
  for (const schedule of state.pending) {
    validateHomingMultiTargetDamageSchedule(schedule);
    const occurrenceId = getScheduleOccurrenceIdentity(schedule);
    if (occurrences.has(occurrenceId)) {
      throw new Error(
        "homing multi-target damage schedule occurrences must be unique",
      );
    }
    occurrences.add(occurrenceId);
  }
}

export function enqueueHomingMultiTargetDamageSchedules(
  state: HomingMultiTargetDamageScheduleState,
  schedules: readonly HomingMultiTargetDamageSchedule[],
): HomingMultiTargetDamageScheduleState {
  validateHomingMultiTargetDamageScheduleState(state);
  if (!Array.isArray(schedules)) {
    throw new Error("homing multi-target damage schedules must be a list");
  }
  for (const schedule of schedules) {
    validateHomingMultiTargetDamageSchedule(schedule);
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

export function consumeHomingMultiTargetDamageSchedules(
  state: HomingMultiTargetDamageScheduleState,
  dueTurnKey: string,
): HomingMultiTargetDamageScheduleConsumption {
  validateHomingMultiTargetDamageScheduleState(state);
  assertNonEmpty(
    dueTurnKey,
    "homing multi-target damage due turn key must not be empty",
  );
  const due: HomingMultiTargetDamageSchedule[] = [];
  const pending = state.pending.filter((schedule) => {
    if (schedule.dueTurnKey !== dueTurnKey) return true;
    due.push(schedule);
    return false;
  });
  return { due, state: { pending } };
}

export function breakHomingMultiTargetDamageSchedules(
  state: HomingMultiTargetDamageScheduleState,
  observation: HomingLockBreakObservation,
): HomingMultiTargetDamageScheduleState {
  validateHomingMultiTargetDamageScheduleState(state);
  const occurrences = getHomingLockBreakOccurrences(observation, "damage");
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
