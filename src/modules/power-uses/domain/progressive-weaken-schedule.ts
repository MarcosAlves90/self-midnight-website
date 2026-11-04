import type { EncounterState } from "../../encounter-state";
import type { ProgressivePowerWeakenRequest } from "./execute-power-attack-weaken";

export interface ProgressivePowerWeakenSchedule {
  id: string;
  occurrenceId?: string;
  initialTurnKey: string;
  dueTurnKey: string;
  request: ProgressivePowerWeakenRequest;
}

export interface ProgressivePowerWeakenScheduleState {
  pending: readonly ProgressivePowerWeakenSchedule[];
}

export interface ProgressivePowerWeakenScheduleConsumption {
  due: readonly ProgressivePowerWeakenSchedule[];
  state: ProgressivePowerWeakenScheduleState;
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
    throw new Error("progressive weaken turn key must be round:participant");
  }
  const round = Number(match[1]);
  if (!Number.isSafeInteger(round) || round <= 0) {
    throw new Error("progressive weaken turn round must be positive");
  }
  assertNonEmpty(
    match[2],
    "progressive weaken turn participant must not be empty",
  );
  return { round, participantId: match[2] };
}

function validateRequest(request: ProgressivePowerWeakenRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("progressive weaken request must be an object");
  }
  assertOwnProperties(
    request,
    [
      "power",
      "actorId",
      "targetId",
      "effectId",
      "traitId",
      "resistanceModifiers",
    ],
    "progressive weaken request fields must be own properties",
  );
  if (request.power === undefined || typeof request.power !== "object") {
    throw new Error("progressive weaken power must be an object");
  }
  assertNonEmpty(
    request.power.id,
    "progressive weaken power id must not be empty",
  );
  assertNonEmpty(
    request.actorId,
    "progressive weaken actor id must not be empty",
  );
  assertNonEmpty(
    request.targetId,
    "progressive weaken target id must not be empty",
  );
  assertNonEmpty(
    request.effectId,
    "progressive weaken effect id must not be empty",
  );
  assertNonEmpty(
    request.traitId,
    "progressive weaken trait id must not be empty",
  );
  if (!Array.isArray(request.resistanceModifiers)) {
    throw new Error("progressive weaken resistance modifiers must be a list");
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "effectRank") &&
    "effectRank" in request
  ) {
    throw new Error("progressive weaken request fields must be own properties");
  }
  if (
    request.effectRank !== undefined &&
    (!Number.isInteger(request.effectRank) ||
      request.effectRank < 0 ||
      request.effectRank > request.power.rank)
  ) {
    throw new Error(
      "progressive weaken effect rank must be a non-negative rank within power rank",
    );
  }
  if (
    !Object.prototype.hasOwnProperty.call(request, "targetIsInsubstantial") &&
    "targetIsInsubstantial" in request
  ) {
    throw new Error("progressive weaken request fields must be own properties");
  }
  if (
    request.targetIsInsubstantial !== undefined &&
    typeof request.targetIsInsubstantial !== "boolean"
  ) {
    throw new Error(
      "progressive weaken target insubstantial flag must be boolean",
    );
  }
}

function getIdentity(request: ProgressivePowerWeakenRequest): string {
  return [
    "progressive-weaken",
    request.power.id,
    request.effectId,
    request.actorId,
    request.targetId,
    request.traitId,
  ].join(":");
}

function getOccurrenceIdentity(id: string, initialTurnKey: string): string {
  return `${id}@${initialTurnKey}`;
}

function getScheduleOccurrenceIdentity(
  schedule: ProgressivePowerWeakenSchedule,
): string {
  return (
    schedule.occurrenceId ??
    getOccurrenceIdentity(schedule.id, schedule.initialTurnKey)
  );
}

export function getNextProgressiveWeakenDueTurnKey(
  encounter: EncounterState,
  targetId: string,
): string {
  const activeParticipantId = encounter.activeParticipantId;
  if (activeParticipantId === null) {
    throw new Error(
      "progressive weaken schedule requires an active encounter participant",
    );
  }
  const targetIndex = encounter.initiativeOrder.indexOf(targetId);
  const activeIndex = encounter.initiativeOrder.indexOf(activeParticipantId);
  if (targetIndex === -1 || activeIndex === -1) {
    throw new Error("progressive weaken schedule target must be in initiative");
  }
  const round =
    targetIndex >= activeIndex ? encounter.round : encounter.round + 1;
  return `${round}:${targetId}`;
}

export function createProgressivePowerWeakenSchedule(
  request: ProgressivePowerWeakenRequest,
  initialTurnKey: string,
  dueTurnKey: string,
): ProgressivePowerWeakenSchedule {
  validateRequest(request);
  const initial = parseTurnKey(initialTurnKey);
  const due = parseTurnKey(dueTurnKey);
  if (due.participantId !== request.targetId) {
    throw new Error(
      "progressive weaken schedule due participant must match target",
    );
  }
  if (due.round < initial.round) {
    throw new Error(
      "progressive weaken schedule due round cannot precede initial round",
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

export function createProgressivePowerWeakenScheduleForEncounter(
  request: ProgressivePowerWeakenRequest,
  encounter: EncounterState,
): ProgressivePowerWeakenSchedule {
  const initialTurnKey = `${encounter.round}:${request.actorId}`;
  return createProgressivePowerWeakenSchedule(
    request,
    initialTurnKey,
    getNextProgressiveWeakenDueTurnKey(encounter, request.targetId),
  );
}

export function createProgressivePowerWeakenScheduleForNextTurn(
  request: ProgressivePowerWeakenRequest,
  currentDueTurnKey: string,
): ProgressivePowerWeakenSchedule {
  const current = parseTurnKey(currentDueTurnKey);
  return createProgressivePowerWeakenSchedule(
    request,
    currentDueTurnKey,
    `${current.round + 1}:${request.targetId}`,
  );
}

export function validateProgressivePowerWeakenSchedule(
  schedule: ProgressivePowerWeakenSchedule,
): void {
  if (typeof schedule !== "object" || schedule === null) {
    throw new Error("progressive weaken schedule must be an object");
  }
  assertOwnProperties(
    schedule,
    ["id", "initialTurnKey", "dueTurnKey", "request"],
    "progressive weaken schedule fields must be own properties",
  );
  validateRequest(schedule.request);
  assertNonEmpty(
    schedule.id,
    "progressive weaken schedule id must not be empty",
  );
  assertNonEmpty(
    schedule.initialTurnKey,
    "progressive weaken schedule initial turn key must not be empty",
  );
  assertNonEmpty(
    schedule.dueTurnKey,
    "progressive weaken schedule due turn key must not be empty",
  );
  const initial = parseTurnKey(schedule.initialTurnKey);
  const due = parseTurnKey(schedule.dueTurnKey);
  if (due.participantId !== schedule.request.targetId) {
    throw new Error(
      "progressive weaken schedule due participant must match target",
    );
  }
  if (due.round < initial.round) {
    throw new Error(
      "progressive weaken schedule due round cannot precede initial round",
    );
  }
  if (Object.prototype.hasOwnProperty.call(schedule, "occurrenceId")) {
    assertNonEmpty(
      schedule.occurrenceId,
      "progressive weaken schedule occurrence id must not be empty",
    );
    if (
      schedule.occurrenceId !==
      getOccurrenceIdentity(schedule.id, schedule.initialTurnKey)
    ) {
      throw new Error(
        "progressive weaken schedule occurrence id does not match schedule",
      );
    }
  }
  if (schedule.id !== getIdentity(schedule.request)) {
    throw new Error("progressive weaken schedule id does not match request");
  }
}

export function validateProgressivePowerWeakenScheduleState(
  state: ProgressivePowerWeakenScheduleState,
): void {
  if (typeof state !== "object" || state === null) {
    throw new Error("progressive weaken schedule state must be an object");
  }
  assertOwnProperties(
    state,
    ["pending"],
    "progressive weaken schedule state fields must be own properties",
  );
  if (!Array.isArray(state.pending)) {
    throw new Error("progressive weaken schedule pending must be a list");
  }
  const occurrences = new Set<string>();
  for (const schedule of state.pending) {
    validateProgressivePowerWeakenSchedule(schedule);
    const occurrenceId = getScheduleOccurrenceIdentity(schedule);
    if (occurrences.has(occurrenceId)) {
      throw new Error(
        "progressive weaken schedule contains duplicate occurrence",
      );
    }
    occurrences.add(occurrenceId);
  }
}

export function enqueueProgressivePowerWeakenSchedules(
  state: ProgressivePowerWeakenScheduleState,
  schedules: readonly ProgressivePowerWeakenSchedule[],
): ProgressivePowerWeakenScheduleState {
  validateProgressivePowerWeakenScheduleState(state);
  if (!Array.isArray(schedules)) {
    throw new Error("progressive weaken schedules must be a list");
  }
  for (const schedule of schedules) {
    validateProgressivePowerWeakenSchedule(schedule);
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

export function consumeProgressivePowerWeakenSchedules(
  state: ProgressivePowerWeakenScheduleState,
  dueTurnKey: string,
): ProgressivePowerWeakenScheduleConsumption {
  validateProgressivePowerWeakenScheduleState(state);
  assertNonEmpty(
    dueTurnKey,
    "progressive weaken due turn key must not be empty",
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
