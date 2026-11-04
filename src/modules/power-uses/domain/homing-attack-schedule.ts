import { countModifierApplications } from "../../powers";
import {
  validatePowerAttackUseRequest,
  type PowerHomingAttackRequest,
} from "./execute-power-attack";
import {
  getHomingLockBreakOccurrences,
  matchesHomingLockBreakOccurrence,
  type HomingLockBreakObservation,
} from "./homing-lock";
import { getHomingScheduleOccurrenceId } from "./homing-occurrence";

const HOMING_MODIFIER_ID = "teleguiado";

export interface HomingAttackSchedule {
  id: string;
  occurrenceId?: string;
  request: PowerHomingAttackRequest;
  dueTurnKey: string;
}

export interface HomingAttackScheduleState {
  pending: readonly HomingAttackSchedule[];
}

export interface HomingAttackScheduleConsumption {
  due: readonly HomingAttackSchedule[];
  state: HomingAttackScheduleState;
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
    throw new Error("homing due turn key must be round:participant");
  }
  assertNonEmpty(match[2], "homing due turn participant must not be empty");
}

function validateHomingRequest(request: PowerHomingAttackRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("homing attack request must be an object");
  }
  assertOwnProperties(
    request,
    ["use", "attemptsRemaining", "nextTurnKey"],
    "homing attack request fields must be own properties",
  );
  validatePowerAttackUseRequest(request.use);
  if (
    !Number.isInteger(request.attemptsRemaining) ||
    request.attemptsRemaining <= 0
  ) {
    throw new Error("homing attempts remaining must be a positive integer");
  }
  assertNonEmpty(request.nextTurnKey, "homing next turn key must not be empty");
  validateTurnKey(request.nextTurnKey);
  if (request.use.rule.homingBreakReason !== undefined) {
    throw new Error("homing retry lock is no longer valid");
  }

  const configuredAttempts = countModifierApplications(
    request.use.power.modifiers,
    request.use.rule.effectId,
    HOMING_MODIFIER_ID,
  );
  if (configuredAttempts === 0) {
    throw new Error("homing retry requires teleguiado");
  }
  if (request.attemptsRemaining > configuredAttempts) {
    throw new Error("homing attempts remaining exceed configured applications");
  }
}

function getDefaultId(request: PowerHomingAttackRequest): string {
  return [
    "homing",
    request.use.power.id,
    request.use.rule.effectId,
    request.use.actorId,
    request.use.targetId,
  ].join(":");
}

function getScheduleOccurrenceIdentity(schedule: HomingAttackSchedule): string {
  return schedule.occurrenceId ?? schedule.id;
}

function cloneRequest(
  request: PowerHomingAttackRequest,
): PowerHomingAttackRequest {
  return {
    ...request,
    use: {
      ...request.use,
      rule: { ...request.use.rule },
      modifiers: [...request.use.modifiers],
      targetDefense: { ...request.use.targetDefense },
    },
  };
}

export function createHomingAttackSchedule(
  request: PowerHomingAttackRequest,
  id?: string,
  occurrenceId?: string,
): HomingAttackSchedule {
  validateHomingRequest(request);
  const scheduleId = id ?? getDefaultId(request);
  assertNonEmpty(scheduleId, "homing schedule id must not be empty");
  const durableOccurrenceId =
    occurrenceId ??
    getHomingScheduleOccurrenceId(scheduleId, request.nextTurnKey);
  assertNonEmpty(
    durableOccurrenceId,
    "homing schedule occurrence id must not be empty",
  );
  return {
    id: scheduleId,
    occurrenceId: durableOccurrenceId,
    request: cloneRequest(request),
    dueTurnKey: request.nextTurnKey,
  };
}

export function validateHomingAttackSchedule(
  schedule: HomingAttackSchedule,
): void {
  if (typeof schedule !== "object" || schedule === null) {
    throw new Error("homing attack schedule must be an object");
  }
  assertOwnProperties(
    schedule,
    ["id", "request", "dueTurnKey"],
    "homing attack schedule fields must be own properties",
  );
  assertNonEmpty(schedule.id, "homing schedule id must not be empty");
  if (Object.prototype.hasOwnProperty.call(schedule, "occurrenceId")) {
    assertNonEmpty(
      schedule.occurrenceId,
      "homing schedule occurrence id must not be empty",
    );
  }
  validateHomingRequest(schedule.request);
  assertNonEmpty(schedule.dueTurnKey, "homing due turn key must not be empty");
  validateTurnKey(schedule.dueTurnKey);
  if (schedule.dueTurnKey !== schedule.request.nextTurnKey) {
    throw new Error("homing due turn key must match request");
  }
}

export function validateHomingAttackScheduleState(
  state: HomingAttackScheduleState,
): void {
  if (typeof state !== "object" || state === null) {
    throw new Error("homing attack schedule state must be an object");
  }
  assertOwnProperties(
    state,
    ["pending"],
    "homing attack schedule state fields must be own properties",
  );
  if (!Array.isArray(state.pending)) {
    throw new Error("homing attack schedule pending must be a list");
  }
  const occurrences = new Set<string>();
  for (const schedule of state.pending) {
    validateHomingAttackSchedule(schedule);
    const occurrenceId = getScheduleOccurrenceIdentity(schedule);
    if (occurrences.has(occurrenceId)) {
      throw new Error("homing attack schedule occurrences must be unique");
    }
    occurrences.add(occurrenceId);
  }
}

export function enqueueHomingAttackSchedules(
  state: HomingAttackScheduleState,
  schedules: readonly HomingAttackSchedule[],
): HomingAttackScheduleState {
  validateHomingAttackScheduleState(state);
  if (!Array.isArray(schedules)) {
    throw new Error("homing attack schedules must be a list");
  }
  for (const schedule of schedules) {
    validateHomingAttackSchedule(schedule);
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

export function consumeHomingAttackSchedules(
  state: HomingAttackScheduleState,
  dueTurnKey: string,
): HomingAttackScheduleConsumption {
  validateHomingAttackScheduleState(state);
  assertNonEmpty(dueTurnKey, "homing due turn key must not be empty");
  const due: HomingAttackSchedule[] = [];
  const pending = state.pending.filter((schedule) => {
    if (schedule.dueTurnKey !== dueTurnKey) return true;
    due.push(schedule);
    return false;
  });
  return { due, state: { pending } };
}

export function breakHomingAttackSchedules(
  state: HomingAttackScheduleState,
  observation: HomingLockBreakObservation,
): HomingAttackScheduleState {
  validateHomingAttackScheduleState(state);
  const occurrences = getHomingLockBreakOccurrences(observation, "single");
  if (occurrences.length === 0) return state;
  const pending = state.pending.filter(
    (schedule) =>
      !occurrences.some((occurrence) =>
        matchesHomingLockBreakOccurrence(
          occurrence,
          schedule.id,
          schedule.occurrenceId ?? schedule.id,
        ),
      ),
  );
  return pending.length === state.pending.length ? state : { pending };
}
