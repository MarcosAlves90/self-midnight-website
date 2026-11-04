import type { ProgressiveSimultaneousPowerWeakenRequest } from "./execute-progressive-simultaneous-weaken";

export interface ProgressiveSimultaneousWeakenSchedule {
  id: string;
  occurrenceId?: string;
  initialTurnKey: string;
  dueTurnKey: string;
  request: ProgressiveSimultaneousPowerWeakenRequest;
}

export interface ProgressiveSimultaneousWeakenScheduleState {
  pending: readonly ProgressiveSimultaneousWeakenSchedule[];
}

export interface ProgressiveSimultaneousWeakenScheduleConsumption {
  due: readonly ProgressiveSimultaneousWeakenSchedule[];
  state: ProgressiveSimultaneousWeakenScheduleState;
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
      "progressive simultaneous weaken turn key must be round:participant",
    );
  }
  const round = Number(match[1]);
  if (!Number.isSafeInteger(round) || round <= 0) {
    throw new Error(
      "progressive simultaneous weaken turn round must be positive",
    );
  }
  assertNonEmpty(
    match[2],
    "progressive simultaneous weaken turn participant must not be empty",
  );
  return { round, participantId: match[2] };
}

function validateRequest(
  request: ProgressiveSimultaneousPowerWeakenRequest,
): void {
  if (typeof request !== "object" || request === null) {
    throw new Error(
      "progressive simultaneous weaken request must be an object",
    );
  }
  assertOwnProperties(
    request,
    [
      "power",
      "actorId",
      "targetId",
      "effectId",
      "traitIds",
      "resistanceModifiers",
    ],
    "progressive simultaneous weaken request fields must be own properties",
  );
  if (request.power === undefined || typeof request.power !== "object") {
    throw new Error("progressive simultaneous weaken power must be an object");
  }
  assertNonEmpty(
    request.power.id,
    "progressive simultaneous weaken power id must not be empty",
  );
  assertNonEmpty(
    request.actorId,
    "progressive simultaneous weaken actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "progressive simultaneous weaken target id must not be empty",
  );
  assertNonEmpty(
    request.effectId,
    "progressive simultaneous weaken effect id must not be empty",
  );
  if (!Array.isArray(request.traitIds) || request.traitIds.length === 0) {
    throw new Error(
      "progressive simultaneous weaken trait ids must be a non-empty list",
    );
  }
  const traitIds = new Set<string>();
  for (const traitId of request.traitIds) {
    assertNonEmpty(
      traitId,
      "progressive simultaneous weaken trait id must not be empty",
    );
    if (traitIds.has(traitId)) {
      throw new Error(
        "progressive simultaneous weaken trait ids must be unique",
      );
    }
    traitIds.add(traitId);
  }
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error(
      "progressive simultaneous weaken resistance modifiers must be a list",
    );
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetIsInsubstantial") &&
    "targetIsInsubstantial" in request
  ) {
    throw new Error(
      "progressive simultaneous weaken request fields must be own properties",
    );
  }
  if (
    request.targetIsInsubstantial !== undefined &&
    typeof request.targetIsInsubstantial !== "boolean"
  ) {
    throw new Error(
      "progressive simultaneous weaken target insubstantial flag must be boolean",
    );
  }
}

function getIdentity(
  request: ProgressiveSimultaneousPowerWeakenRequest,
): string {
  return (
    [
      "progressive-simultaneous-weaken",
      request.power.id,
      request.effectId,
      request.actorId,
      request.targetId,
    ].join(":") + `:${JSON.stringify([...request.traitIds].sort())}`
  );
}

function getOccurrenceIdentity(id: string, initialTurnKey: string): string {
  return `${id}@${initialTurnKey}`;
}

function getScheduleOccurrenceIdentity(
  schedule: ProgressiveSimultaneousWeakenSchedule,
): string {
  return (
    schedule.occurrenceId ??
    getOccurrenceIdentity(schedule.id, schedule.initialTurnKey)
  );
}

export function createProgressiveSimultaneousWeakenSchedule(
  request: ProgressiveSimultaneousPowerWeakenRequest,
  initialTurnKey: string,
  dueTurnKey: string,
): ProgressiveSimultaneousWeakenSchedule {
  validateRequest(request);
  const initial = parseTurnKey(initialTurnKey);
  const due = parseTurnKey(dueTurnKey);
  if (due.participantId !== request.targetId) {
    throw new Error(
      "progressive simultaneous weaken schedule due participant must match target",
    );
  }
  if (due.round < initial.round) {
    throw new Error(
      "progressive simultaneous weaken schedule due round cannot precede initial round",
    );
  }
  const id = getIdentity(request);
  return {
    id,
    occurrenceId: getOccurrenceIdentity(id, initialTurnKey),
    initialTurnKey,
    dueTurnKey,
    request,
  };
}

export function createProgressiveSimultaneousWeakenScheduleForNextTurn(
  request: ProgressiveSimultaneousPowerWeakenRequest,
  currentDueTurnKey: string,
): ProgressiveSimultaneousWeakenSchedule {
  const current = parseTurnKey(currentDueTurnKey);
  return createProgressiveSimultaneousWeakenSchedule(
    request,
    currentDueTurnKey,
    `${current.round + 1}:${request.targetId}`,
  );
}

export function validateProgressiveSimultaneousWeakenSchedule(
  schedule: ProgressiveSimultaneousWeakenSchedule,
): void {
  if (typeof schedule !== "object" || schedule === null) {
    throw new Error(
      "progressive simultaneous weaken schedule must be an object",
    );
  }
  assertOwnProperties(
    schedule,
    ["id", "initialTurnKey", "dueTurnKey", "request"],
    "progressive simultaneous weaken schedule fields must be own properties",
  );
  validateRequest(schedule.request);
  assertNonEmpty(
    schedule.id,
    "progressive simultaneous weaken schedule id must not be empty",
  );
  assertNonEmpty(
    schedule.initialTurnKey,
    "progressive simultaneous weaken schedule initial turn key must not be empty",
  );
  assertNonEmpty(
    schedule.dueTurnKey,
    "progressive simultaneous weaken schedule due turn key must not be empty",
  );
  const initial = parseTurnKey(schedule.initialTurnKey);
  const due = parseTurnKey(schedule.dueTurnKey);
  if (due.participantId !== schedule.request.targetId) {
    throw new Error(
      "progressive simultaneous weaken schedule due participant must match target",
    );
  }
  if (due.round < initial.round) {
    throw new Error(
      "progressive simultaneous weaken schedule due round cannot precede initial round",
    );
  }
  if (Object.prototype.hasOwnProperty.call(schedule, "occurrenceId")) {
    assertNonEmpty(
      schedule.occurrenceId,
      "progressive simultaneous weaken schedule occurrence id must not be empty",
    );
    if (
      schedule.occurrenceId !==
      getOccurrenceIdentity(schedule.id, schedule.initialTurnKey)
    ) {
      throw new Error(
        "progressive simultaneous weaken schedule occurrence id does not match schedule",
      );
    }
  }
  if (schedule.id !== getIdentity(schedule.request)) {
    throw new Error(
      "progressive simultaneous weaken schedule id does not match request",
    );
  }
}

export function validateProgressiveSimultaneousWeakenScheduleState(
  state: ProgressiveSimultaneousWeakenScheduleState,
): void {
  if (typeof state !== "object" || state === null) {
    throw new Error(
      "progressive simultaneous weaken schedule state must be an object",
    );
  }
  assertOwnProperties(
    state,
    ["pending"],
    "progressive simultaneous weaken schedule state fields must be own properties",
  );
  if (!Array.isArray(state.pending)) {
    throw new Error(
      "progressive simultaneous weaken schedule pending must be a list",
    );
  }
  const occurrences = new Set<string>();
  for (const schedule of state.pending) {
    validateProgressiveSimultaneousWeakenSchedule(schedule);
    const occurrenceId = getScheduleOccurrenceIdentity(schedule);
    if (occurrences.has(occurrenceId)) {
      throw new Error(
        "progressive simultaneous weaken schedule contains duplicate occurrence",
      );
    }
    occurrences.add(occurrenceId);
  }
}

export function enqueueProgressiveSimultaneousWeakenSchedules(
  state: ProgressiveSimultaneousWeakenScheduleState,
  schedules: readonly ProgressiveSimultaneousWeakenSchedule[],
): ProgressiveSimultaneousWeakenScheduleState {
  validateProgressiveSimultaneousWeakenScheduleState(state);
  if (!Array.isArray(schedules)) {
    throw new Error("progressive simultaneous weaken schedules must be a list");
  }
  for (const schedule of schedules) {
    validateProgressiveSimultaneousWeakenSchedule(schedule);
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

export function consumeProgressiveSimultaneousWeakenSchedules(
  state: ProgressiveSimultaneousWeakenScheduleState,
  dueTurnKey: string,
): ProgressiveSimultaneousWeakenScheduleConsumption {
  validateProgressiveSimultaneousWeakenScheduleState(state);
  assertNonEmpty(
    dueTurnKey,
    "progressive simultaneous weaken due turn key must not be empty",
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
