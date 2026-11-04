import {
  validateHomingMultiTargetAfflictionSchedule,
  validateHomingMultiTargetAfflictionScheduleState,
  type HomingMultiTargetAfflictionSchedule,
  type HomingMultiTargetAfflictionScheduleState,
} from "./homing-multi-target-affliction-schedule";
import {
  validateHomingMultiTargetDamageSchedule,
  validateHomingMultiTargetDamageScheduleState,
  type HomingMultiTargetDamageSchedule,
  type HomingMultiTargetDamageScheduleState,
} from "./homing-multi-target-damage-schedule";
import {
  validateHomingMultiTargetWeakenSchedule,
  validateHomingMultiTargetWeakenScheduleState,
  type HomingMultiTargetWeakenSchedule,
  type HomingMultiTargetWeakenScheduleState,
} from "./homing-multi-target-weaken-schedule";

export const HOMING_MULTI_TARGET_SCHEDULE_VERSION = 1 as const;

export type HomingMultiTargetScheduleKind = "damage" | "affliction" | "weaken";

export type HomingMultiTargetScheduleEntry =
  | {
      kind: "damage";
      schedule: HomingMultiTargetDamageSchedule;
    }
  | {
      kind: "affliction";
      schedule: HomingMultiTargetAfflictionSchedule;
    }
  | {
      kind: "weaken";
      schedule: HomingMultiTargetWeakenSchedule;
    };

export interface HomingMultiTargetScheduleState {
  version: typeof HOMING_MULTI_TARGET_SCHEDULE_VERSION;
  pending: readonly HomingMultiTargetScheduleEntry[];
}

export interface HomingMultiTargetScheduleStateSources {
  damage?: HomingMultiTargetDamageScheduleState;
  affliction?: HomingMultiTargetAfflictionScheduleState;
  weaken?: HomingMultiTargetWeakenScheduleState;
}

export interface HomingMultiTargetScheduleStateSplit {
  damage: HomingMultiTargetDamageScheduleState;
  affliction: HomingMultiTargetAfflictionScheduleState;
  weaken: HomingMultiTargetWeakenScheduleState;
}

export interface HomingMultiTargetScheduleConsumption {
  due: readonly HomingMultiTargetScheduleEntry[];
  state: HomingMultiTargetScheduleState;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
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

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function getEntryIdentity(entry: HomingMultiTargetScheduleEntry): string {
  const occurrenceId = entry.schedule.occurrenceId ?? entry.schedule.id;
  return `${entry.kind}:${occurrenceId}`;
}

export function validateHomingMultiTargetScheduleEntry(
  entry: unknown,
): asserts entry is HomingMultiTargetScheduleEntry {
  if (!isRecord(entry)) {
    throw new Error("homing multi-target schedule entry must be an object");
  }
  assertOwnProperties(
    entry,
    ["kind", "schedule"],
    "homing multi-target schedule entry fields must be own properties",
  );

  switch (entry.kind) {
    case "damage":
      validateHomingMultiTargetDamageSchedule(
        entry.schedule as HomingMultiTargetDamageSchedule,
      );
      return;
    case "affliction":
      validateHomingMultiTargetAfflictionSchedule(
        entry.schedule as HomingMultiTargetAfflictionSchedule,
      );
      return;
    case "weaken":
      validateHomingMultiTargetWeakenSchedule(
        entry.schedule as HomingMultiTargetWeakenSchedule,
      );
      return;
    default:
      throw new Error("homing multi-target schedule kind is unsupported");
  }
}

export function validateHomingMultiTargetScheduleState(
  state: unknown,
): asserts state is HomingMultiTargetScheduleState {
  if (!isRecord(state)) {
    throw new Error("homing multi-target schedule state must be an object");
  }
  assertOwnProperties(
    state,
    ["version", "pending"],
    "homing multi-target schedule state fields must be own properties",
  );
  if (state.version !== HOMING_MULTI_TARGET_SCHEDULE_VERSION) {
    throw new Error("homing multi-target schedule version is unsupported");
  }
  if (!Array.isArray(state.pending)) {
    throw new Error("homing multi-target schedule pending must be a list");
  }

  const identities = new Set<string>();
  for (const entry of state.pending) {
    validateHomingMultiTargetScheduleEntry(entry);
    const identity = getEntryIdentity(entry);
    if (identities.has(identity)) {
      throw new Error(
        "homing multi-target schedule occurrences must be unique",
      );
    }
    identities.add(identity);
  }
}

export function createHomingMultiTargetScheduleState(
  sources: HomingMultiTargetScheduleStateSources = {},
): HomingMultiTargetScheduleState {
  if (sources.damage !== undefined) {
    validateHomingMultiTargetDamageScheduleState(sources.damage);
  }
  if (sources.affliction !== undefined) {
    validateHomingMultiTargetAfflictionScheduleState(sources.affliction);
  }
  if (sources.weaken !== undefined) {
    validateHomingMultiTargetWeakenScheduleState(sources.weaken);
  }

  const pending: HomingMultiTargetScheduleEntry[] = [];
  for (const schedule of sources.damage?.pending ?? []) {
    pending.push({ kind: "damage", schedule });
  }
  for (const schedule of sources.affliction?.pending ?? []) {
    pending.push({ kind: "affliction", schedule });
  }
  for (const schedule of sources.weaken?.pending ?? []) {
    pending.push({ kind: "weaken", schedule });
  }
  const state: HomingMultiTargetScheduleState = {
    version: HOMING_MULTI_TARGET_SCHEDULE_VERSION,
    pending,
  };
  validateHomingMultiTargetScheduleState(state);
  return state;
}

export function splitHomingMultiTargetScheduleState(
  state: HomingMultiTargetScheduleState,
): HomingMultiTargetScheduleStateSplit {
  validateHomingMultiTargetScheduleState(state);
  const damage: HomingMultiTargetDamageSchedule[] = [];
  const affliction: HomingMultiTargetAfflictionSchedule[] = [];
  const weaken: HomingMultiTargetWeakenSchedule[] = [];

  for (const entry of state.pending) {
    switch (entry.kind) {
      case "damage":
        damage.push(entry.schedule);
        break;
      case "affliction":
        affliction.push(entry.schedule);
        break;
      case "weaken":
        weaken.push(entry.schedule);
        break;
    }
  }

  return {
    damage: { pending: damage },
    affliction: { pending: affliction },
    weaken: { pending: weaken },
  };
}

export function enqueueHomingMultiTargetSchedules(
  state: HomingMultiTargetScheduleState,
  entries: readonly HomingMultiTargetScheduleEntry[],
): HomingMultiTargetScheduleState {
  validateHomingMultiTargetScheduleState(state);
  if (!Array.isArray(entries)) {
    throw new Error("homing multi-target schedules must be a list");
  }
  for (const entry of entries) {
    validateHomingMultiTargetScheduleEntry(entry);
  }

  const pending = [...state.pending];
  for (const entry of entries) {
    const identity = getEntryIdentity(entry);
    const existingIndex = pending.findIndex(
      (candidate) => getEntryIdentity(candidate) === identity,
    );
    if (existingIndex === -1) {
      pending.push(entry);
    } else {
      pending[existingIndex] = entry;
    }
  }
  const next = { version: HOMING_MULTI_TARGET_SCHEDULE_VERSION, pending };
  validateHomingMultiTargetScheduleState(next);
  return next;
}

export function consumeHomingMultiTargetSchedules(
  state: HomingMultiTargetScheduleState,
  dueTurnKey: string,
): HomingMultiTargetScheduleConsumption {
  validateHomingMultiTargetScheduleState(state);
  assertNonEmpty(
    dueTurnKey,
    "homing multi-target schedule due turn key must not be empty",
  );
  const due: HomingMultiTargetScheduleEntry[] = [];
  const pending = state.pending.filter((entry) => {
    if (entry.schedule.dueTurnKey !== dueTurnKey) return true;
    due.push(entry);
    return false;
  });
  return {
    due,
    state: { version: HOMING_MULTI_TARGET_SCHEDULE_VERSION, pending },
  };
}
