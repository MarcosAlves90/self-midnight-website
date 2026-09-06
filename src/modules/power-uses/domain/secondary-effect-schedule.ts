import type { SecondaryDamageResistanceRequest } from "./execute-power-attack-damage-resistance";
import type { SecondaryAfflictionRequest } from "./execute-secondary-power-attack-affliction";
import type { SecondaryWeakenRequest } from "./execute-secondary-power-attack-weaken";

export type SecondaryEffectKind = "damage" | "affliction" | "weaken";

interface SecondaryEffectScheduleBase {
  id: string;
  occurrenceId?: string;
  initialTurnKey: string;
  dueTurnKey: string;
}

export type SecondaryEffectSchedule =
  | (SecondaryEffectScheduleBase & {
      kind: "damage";
      request: SecondaryDamageResistanceRequest;
    })
  | (SecondaryEffectScheduleBase & {
      kind: "affliction";
      request: SecondaryAfflictionRequest;
    })
  | (SecondaryEffectScheduleBase & {
      kind: "weaken";
      request: SecondaryWeakenRequest;
    });

export interface SecondaryEffectScheduleState {
  pending: readonly SecondaryEffectSchedule[];
}

export interface SecondaryEffectScheduleConsumption {
  due: readonly SecondaryEffectSchedule[];
  state: SecondaryEffectScheduleState;
}

type SecondaryEffectRequest = SecondaryEffectSchedule["request"];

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

function getNextTurnKey(initialTurnKey: string): string {
  const match = /^(\d+):(.+)$/.exec(initialTurnKey);
  if (match === null) {
    throw new Error(
      "secondary effect initial turn key must be round:participant",
    );
  }
  const round = Number(match[1]);
  if (!Number.isSafeInteger(round) || round <= 0) {
    throw new Error("secondary effect initial turn round must be positive");
  }
  assertNonEmpty(
    match[2],
    "secondary effect initial turn participant must not be empty",
  );
  return `${round + 1}:${match[2]}`;
}

function validateRequest(request: SecondaryEffectRequest): void {
  if (typeof request !== "object" || request === null) {
    throw new Error("secondary effect request must be an object");
  }
  if (typeof request.use !== "object" || request.use === null) {
    throw new Error("secondary effect use must be an object");
  }
  assertNonEmpty(
    request.use.power.id,
    "secondary effect power id must not be empty",
  );
  assertNonEmpty(
    request.use.actorId,
    "secondary effect actor id must not be empty",
  );
  assertNonEmpty(
    request.use.targetId,
    "secondary effect target id must not be empty",
  );
  assertNonEmpty(
    request.use.rule.effectId,
    "secondary effect effect id must not be empty",
  );
  assertNonEmpty(
    request.initialTurnKey,
    "secondary effect initial turn key must not be empty",
  );
}

function getIdentity(
  kind: SecondaryEffectKind,
  request: SecondaryEffectRequest,
): string {
  return [
    kind,
    request.use.power.id,
    request.use.rule.effectId,
    request.use.actorId,
    request.use.targetId,
  ].join(":");
}

function getOccurrenceIdentity(id: string, initialTurnKey: string): string {
  return id + "@" + initialTurnKey;
}

function getScheduleOccurrenceIdentity(
  schedule: SecondaryEffectSchedule,
): string {
  return (
    schedule.occurrenceId ??
    getOccurrenceIdentity(schedule.id, schedule.initialTurnKey)
  );
}

export function createSecondaryEffectSchedule(
  kind: "damage",
  request: SecondaryDamageResistanceRequest,
): SecondaryEffectSchedule & { kind: "damage" };
export function createSecondaryEffectSchedule(
  kind: "affliction",
  request: SecondaryAfflictionRequest,
): SecondaryEffectSchedule & { kind: "affliction" };
export function createSecondaryEffectSchedule(
  kind: "weaken",
  request: SecondaryWeakenRequest,
): SecondaryEffectSchedule & { kind: "weaken" };
export function createSecondaryEffectSchedule(
  kind: SecondaryEffectKind,
  request: SecondaryEffectRequest,
): SecondaryEffectSchedule {
  if (kind !== "damage" && kind !== "affliction" && kind !== "weaken") {
    throw new Error("secondary effect kind is invalid");
  }
  validateRequest(request);
  const id = getIdentity(kind, request);
  return {
    id,
    occurrenceId: getOccurrenceIdentity(id, request.initialTurnKey),
    kind,
    request,
    initialTurnKey: request.initialTurnKey,
    dueTurnKey: getNextTurnKey(request.initialTurnKey),
  } as SecondaryEffectSchedule;
}

export function validateSecondaryEffectSchedule(
  schedule: SecondaryEffectSchedule,
): void {
  if (typeof schedule !== "object" || schedule === null) {
    throw new Error("secondary effect schedule must be an object");
  }
  assertOwnProperties(
    schedule,
    ["id", "kind", "request", "initialTurnKey", "dueTurnKey"],
    "secondary effect schedule fields must be own properties",
  );
  assertNonEmpty(schedule.id, "secondary effect schedule id must not be empty");
  if (Object.prototype.hasOwnProperty.call(schedule, "occurrenceId")) {
    assertNonEmpty(
      schedule.occurrenceId,
      "secondary effect schedule occurrence id must not be empty",
    );
    if (
      schedule.occurrenceId !==
      getOccurrenceIdentity(schedule.id, schedule.initialTurnKey)
    ) {
      throw new Error(
        "secondary effect schedule occurrence id does not match schedule",
      );
    }
  }
  if (
    schedule.kind !== "damage" &&
    schedule.kind !== "affliction" &&
    schedule.kind !== "weaken"
  ) {
    throw new Error("secondary effect schedule kind is invalid");
  }
  validateRequest(schedule.request);
  assertNonEmpty(
    schedule.initialTurnKey,
    "secondary effect schedule initial turn key must not be empty",
  );
  assertNonEmpty(
    schedule.dueTurnKey,
    "secondary effect schedule due turn key must not be empty",
  );
  if (schedule.initialTurnKey !== schedule.request.initialTurnKey) {
    throw new Error(
      "secondary effect schedule initial turn key must match request",
    );
  }
  if (schedule.id !== getIdentity(schedule.kind, schedule.request)) {
    throw new Error("secondary effect schedule id does not match request");
  }
  if (schedule.dueTurnKey !== getNextTurnKey(schedule.initialTurnKey)) {
    throw new Error(
      "secondary effect schedule due turn key does not match request",
    );
  }
}

export function validateSecondaryEffectScheduleState(
  state: SecondaryEffectScheduleState,
): void {
  if (typeof state !== "object" || state === null) {
    throw new Error("secondary effect schedule state must be an object");
  }
  assertOwnProperties(
    state,
    ["pending"],
    "secondary effect schedule state fields must be own properties",
  );
  if (!Array.isArray(state.pending)) {
    throw new Error("secondary effect schedule pending must be a list");
  }
  const occurrenceIds = new Set<string>();
  for (const schedule of state.pending) {
    validateSecondaryEffectSchedule(schedule);
    const occurrenceId = getScheduleOccurrenceIdentity(schedule);
    if (occurrenceIds.has(occurrenceId)) {
      throw new Error(
        "secondary effect schedule occurrence ids must be unique",
      );
    }
    occurrenceIds.add(occurrenceId);
  }
}

export function enqueueSecondaryEffectSchedules(
  state: SecondaryEffectScheduleState,
  schedules: readonly SecondaryEffectSchedule[],
): SecondaryEffectScheduleState {
  validateSecondaryEffectScheduleState(state);
  if (!Array.isArray(schedules)) {
    throw new Error("secondary effect schedules must be a list");
  }
  for (const schedule of schedules) {
    validateSecondaryEffectSchedule(schedule);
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

export function consumeSecondaryEffectSchedules(
  state: SecondaryEffectScheduleState,
  dueTurnKey: string,
): SecondaryEffectScheduleConsumption {
  validateSecondaryEffectScheduleState(state);
  assertNonEmpty(dueTurnKey, "secondary effect due turn key must not be empty");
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
