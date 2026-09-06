import type { ProgressiveAfflictionSaveRequest } from "./execute-power-saving-affliction";

export interface ProgressiveAfflictionSchedule {
  id: string;
  occurrenceId?: string;
  initialTurnKey: string;
  dueTurnKey: string;
  request: ProgressiveAfflictionSaveRequest;
}

export interface ProgressiveAfflictionScheduleState {
  pending: readonly ProgressiveAfflictionSchedule[];
}

export interface ProgressiveAfflictionScheduleConsumption {
  due: readonly ProgressiveAfflictionSchedule[];
  state: ProgressiveAfflictionScheduleState;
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

function parseTurnKey(turnKey: string): {
  round: number;
  participantId: string;
} {
  const match = /^(\d+):(.+)$/.exec(turnKey);
  if (match === null) {
    throw new Error(
      "progressive affliction turn key must be round:participant",
    );
  }
  const round = Number(match[1]);
  if (!Number.isSafeInteger(round) || round <= 0) {
    throw new Error("progressive affliction turn round must be positive");
  }
  assertNonEmpty(
    match[2],
    "progressive affliction turn participant must not be empty",
  );
  return { round, participantId: match[2] };
}

function getDueTurnKey(initialTurnKey: string, targetId: string): string {
  const { round } = parseTurnKey(initialTurnKey);
  assertNonEmpty(
    targetId,
    "progressive affliction target id must not be empty",
  );
  return `${round + 1}:${targetId}`;
}

function validateRequest(request: ProgressiveAfflictionSaveRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("progressive affliction request must be an object");
  }
  assertOwnProperties(
    request,
    [
      "power",
      "actorId",
      "targetId",
      "effectId",
      "modifiers",
      "conditionInstanceIdPrefix",
    ],
    "progressive affliction request fields must be own properties",
  );
  if (request.power === undefined || typeof request.power !== "object") {
    throw new Error("progressive affliction power must be an object");
  }
  assertNonEmpty(
    request.power.id,
    "progressive affliction power id must not be empty",
  );
  assertNonEmpty(
    request.actorId,
    "progressive affliction actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "progressive affliction target id must not be empty",
  );
  assertNonEmpty(
    request.effectId,
    "progressive affliction effect id must not be empty",
  );
  assertNonEmpty(
    request.conditionInstanceIdPrefix,
    "progressive affliction condition instance id prefix must not be empty",
  );
  if (!Array.isArray(request.modifiers)) {
    throw new Error("progressive affliction modifiers must be a list");
  }
}

function getIdentity(request: ProgressiveAfflictionSaveRequest): string {
  return [
    "progressive-affliction",
    request.power.id,
    request.effectId,
    request.actorId,
    request.targetId,
    request.conditionInstanceIdPrefix,
  ].join(":");
}

function getOccurrenceIdentity(id: string, initialTurnKey: string): string {
  return `${id}@${initialTurnKey}`;
}

function getScheduleOccurrenceIdentity(
  schedule: ProgressiveAfflictionSchedule,
): string {
  return (
    schedule.occurrenceId ??
    getOccurrenceIdentity(schedule.id, schedule.initialTurnKey)
  );
}

export function createProgressiveAfflictionSchedule(
  request: ProgressiveAfflictionSaveRequest,
  initialTurnKey: string,
): ProgressiveAfflictionSchedule {
  validateRequest(request);
  parseTurnKey(initialTurnKey);
  const id = getIdentity(request);
  return {
    id,
    occurrenceId: getOccurrenceIdentity(id, initialTurnKey),
    initialTurnKey,
    dueTurnKey: getDueTurnKey(initialTurnKey, request.targetId),
    request,
  };
}

export function validateProgressiveAfflictionSchedule(
  schedule: ProgressiveAfflictionSchedule,
): void {
  if (typeof schedule !== "object" || schedule === null) {
    throw new Error("progressive affliction schedule must be an object");
  }
  assertOwnProperties(
    schedule,
    ["id", "initialTurnKey", "dueTurnKey", "request"],
    "progressive affliction schedule fields must be own properties",
  );
  validateRequest(schedule.request);
  assertNonEmpty(
    schedule.id,
    "progressive affliction schedule id must not be empty",
  );
  assertNonEmpty(
    schedule.initialTurnKey,
    "progressive affliction schedule initial turn key must not be empty",
  );
  assertNonEmpty(
    schedule.dueTurnKey,
    "progressive affliction schedule due turn key must not be empty",
  );
  parseTurnKey(schedule.initialTurnKey);
  if (Object.prototype.hasOwnProperty.call(schedule, "occurrenceId")) {
    assertNonEmpty(
      schedule.occurrenceId,
      "progressive affliction schedule occurrence id must not be empty",
    );
    if (
      schedule.occurrenceId !==
      getOccurrenceIdentity(schedule.id, schedule.initialTurnKey)
    ) {
      throw new Error(
        "progressive affliction schedule occurrence id does not match schedule",
      );
    }
  }
  if (schedule.id !== getIdentity(schedule.request)) {
    throw new Error(
      "progressive affliction schedule id does not match request",
    );
  }
  if (
    schedule.dueTurnKey !==
    getDueTurnKey(schedule.initialTurnKey, schedule.request.targetId)
  ) {
    throw new Error(
      "progressive affliction schedule due turn key does not match request",
    );
  }
}

export function validateProgressiveAfflictionScheduleState(
  state: ProgressiveAfflictionScheduleState,
): void {
  if (typeof state !== "object" || state === null) {
    throw new Error("progressive affliction schedule state must be an object");
  }
  assertOwnProperties(
    state,
    ["pending"],
    "progressive affliction schedule state fields must be own properties",
  );
  if (!Array.isArray(state.pending)) {
    throw new Error("progressive affliction schedule pending must be a list");
  }
  const occurrences = new Set<string>();
  for (const schedule of state.pending) {
    validateProgressiveAfflictionSchedule(schedule);
    const occurrenceId = getScheduleOccurrenceIdentity(schedule);
    if (occurrences.has(occurrenceId)) {
      throw new Error(
        "progressive affliction schedule contains duplicate occurrence",
      );
    }
    occurrences.add(occurrenceId);
  }
}

export function enqueueProgressiveAfflictionSchedules(
  state: ProgressiveAfflictionScheduleState,
  schedules: readonly ProgressiveAfflictionSchedule[],
): ProgressiveAfflictionScheduleState {
  validateProgressiveAfflictionScheduleState(state);
  if (!Array.isArray(schedules)) {
    throw new Error("progressive affliction schedules must be a list");
  }
  for (const schedule of schedules) {
    validateProgressiveAfflictionSchedule(schedule);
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

export function consumeProgressiveAfflictionSchedules(
  state: ProgressiveAfflictionScheduleState,
  dueTurnKey: string,
): ProgressiveAfflictionScheduleConsumption {
  validateProgressiveAfflictionScheduleState(state);
  assertNonEmpty(
    dueTurnKey,
    "progressive affliction due turn key must not be empty",
  );
  const due = state.pending.filter(
    (schedule) => schedule.dueTurnKey === dueTurnKey,
  );
  if (due.length === 0) {
    return { due: [], state };
  }
  return {
    due,
    state: {
      pending: state.pending.filter(
        (schedule) => schedule.dueTurnKey !== dueTurnKey,
      ),
    },
  };
}
