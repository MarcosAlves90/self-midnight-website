export const HOMING_LOCK_BREAK_REASONS = [
  "concealment",
  "countered",
  "different-target",
] as const;

export type HomingLockBreakReason = (typeof HOMING_LOCK_BREAK_REASONS)[number];

export const HOMING_SCHEDULE_FAMILIES = [
  "single",
  "damage",
  "affliction",
  "weaken",
] as const;

export type HomingScheduleFamily = (typeof HOMING_SCHEDULE_FAMILIES)[number];

export interface HomingLockBreakOccurrence {
  kind: HomingScheduleFamily;
  scheduleId: string;
}

export interface HomingLockBreakObservation {
  reason: HomingLockBreakReason;
  occurrences: readonly HomingLockBreakOccurrence[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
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

function isHomingLockBreakReason(
  value: unknown,
): value is HomingLockBreakReason {
  return (
    typeof value === "string" &&
    HOMING_LOCK_BREAK_REASONS.includes(value as HomingLockBreakReason)
  );
}

function isHomingScheduleFamily(value: unknown): value is HomingScheduleFamily {
  return (
    typeof value === "string" &&
    HOMING_SCHEDULE_FAMILIES.includes(value as HomingScheduleFamily)
  );
}

export function validateHomingLockBreakObservation(
  observation: unknown,
): asserts observation is HomingLockBreakObservation {
  if (!isRecord(observation)) {
    throw new Error("homing lock break observation must be an object");
  }
  assertOwnProperties(
    observation,
    ["reason", "occurrences"],
    "homing lock break observation fields must be own properties",
  );
  if (!isHomingLockBreakReason(observation.reason)) {
    throw new Error("homing lock break reason is unsupported");
  }
  if (
    !Array.isArray(observation.occurrences) ||
    observation.occurrences.length === 0
  ) {
    throw new Error("homing lock break occurrences must be a non-empty list");
  }

  const identities = new Set<string>();
  for (const occurrence of observation.occurrences) {
    if (!isRecord(occurrence)) {
      throw new Error("homing lock break occurrence must be an object");
    }
    assertOwnProperties(
      occurrence,
      ["kind", "scheduleId"],
      "homing lock break occurrence fields must be own properties",
    );
    if (!isHomingScheduleFamily(occurrence.kind)) {
      throw new Error("homing lock break schedule family is unsupported");
    }
    assertNonEmpty(
      occurrence.scheduleId,
      "homing lock break schedule id must not be empty",
    );
    const identity = `${occurrence.kind}:${occurrence.scheduleId}`;
    if (identities.has(identity)) {
      throw new Error("homing lock break occurrences must be unique");
    }
    identities.add(identity);
  }
}

export function getHomingLockBreakScheduleIds(
  observation: HomingLockBreakObservation,
  kind: HomingScheduleFamily,
): ReadonlySet<string> {
  validateHomingLockBreakObservation(observation);
  if (!isHomingScheduleFamily(kind)) {
    throw new Error("homing lock break schedule family is unsupported");
  }
  return new Set(
    observation.occurrences
      .filter((occurrence) => occurrence.kind === kind)
      .map((occurrence) => occurrence.scheduleId),
  );
}
