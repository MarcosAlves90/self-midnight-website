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
  occurrenceId?: string;
  groupId?: string;
}

export interface HomingLockBreakObservation {
  observerId?: string;
  reason: HomingLockBreakReason;
  occurrences: readonly HomingLockBreakOccurrence[];
}

export interface HomingLockBreakAuthorization {
  authorizedObserverIds: readonly string[];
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
  if (Object.prototype.hasOwnProperty.call(observation, "observerId")) {
    assertNonEmpty(
      observation.observerId,
      "homing lock break observer id must not be empty",
    );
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
    if (Object.prototype.hasOwnProperty.call(occurrence, "occurrenceId")) {
      assertNonEmpty(
        occurrence.occurrenceId,
        "homing lock break occurrence id must not be empty",
      );
    }
    if (Object.prototype.hasOwnProperty.call(occurrence, "groupId")) {
      assertNonEmpty(
        occurrence.groupId,
        "homing lock break occurrence group id must not be empty",
      );
      if (occurrence.kind === "single") {
        throw new Error(
          "homing lock break occurrence group id is unsupported for single",
        );
      }
    }
    const identity = JSON.stringify([
      occurrence.kind,
      occurrence.scheduleId,
      occurrence.occurrenceId ?? occurrence.scheduleId,
      occurrence.groupId ?? null,
    ]);
    if (identities.has(identity)) {
      throw new Error("homing lock break occurrences must be unique");
    }
    identities.add(identity);
  }
}

function validateAuthorization(
  authorization: unknown,
): asserts authorization is HomingLockBreakAuthorization {
  if (
    !isRecord(authorization) ||
    !Array.isArray(authorization.authorizedObserverIds)
  ) {
    throw new Error("homing lock break authorization must list observer ids");
  }
  for (const observerId of authorization.authorizedObserverIds) {
    assertNonEmpty(
      observerId,
      "authorized homing lock break observer id must not be empty",
    );
  }
}

export function assertHomingLockBreakAuthorized(
  observation: HomingLockBreakObservation,
  authorization: HomingLockBreakAuthorization,
): void {
  validateHomingLockBreakObservation(observation);
  validateAuthorization(authorization);
  if (observation.observerId === undefined) {
    throw new Error("homing lock break observer id is required");
  }
  if (!authorization.authorizedObserverIds.includes(observation.observerId)) {
    throw new Error("homing lock break observer is not authorized");
  }
}

export function getHomingLockBreakScheduleIds(
  observation: HomingLockBreakObservation,
  kind: HomingScheduleFamily,
): ReadonlySet<string> {
  return new Set(
    getHomingLockBreakOccurrences(observation, kind).map(
      (occurrence) => occurrence.scheduleId,
    ),
  );
}

export function getHomingLockBreakOccurrences(
  observation: HomingLockBreakObservation,
  kind: HomingScheduleFamily,
): readonly HomingLockBreakOccurrence[] {
  validateHomingLockBreakObservation(observation);
  if (!isHomingScheduleFamily(kind)) {
    throw new Error("homing lock break schedule family is unsupported");
  }
  return observation.occurrences.filter(
    (occurrence) => occurrence.kind === kind,
  );
}

export function matchesHomingLockBreakOccurrence(
  occurrence: HomingLockBreakOccurrence,
  scheduleId: string,
  scheduleOccurrenceId: string,
  scheduleGroupId?: string,
): boolean {
  return (
    occurrence.scheduleId === scheduleId &&
    (occurrence.occurrenceId === undefined
      ? scheduleOccurrenceId === scheduleId
      : occurrence.occurrenceId === scheduleOccurrenceId) &&
    (occurrence.groupId === undefined
      ? scheduleGroupId === undefined
      : occurrence.groupId === scheduleGroupId)
  );
}
