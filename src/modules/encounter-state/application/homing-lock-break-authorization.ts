import type { HomingLockBreakAuthorization } from "../../power-uses/domain/homing-lock";

export const HOMING_LOCK_BREAK_OBSERVER_ROLE =
  "encounter:homing-lock-break-observer" as const;

export interface EncounterAuthorizationPrincipal {
  subjectId: string;
  roles: readonly string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function assertNonEmpty(value: unknown, message: string): void {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function validatePrincipal(
  principal: unknown,
): asserts principal is EncounterAuthorizationPrincipal {
  if (!isRecord(principal)) {
    throw new Error("encounter authorization principal must be an object");
  }

  assertNonEmpty(
    principal.subjectId,
    "encounter authorization subject id must not be empty",
  );

  if (!Array.isArray(principal.roles)) {
    throw new Error("encounter authorization roles must be a list");
  }

  for (const role of principal.roles) {
    assertNonEmpty(role, "encounter authorization role must not be empty");
  }
}

export function createHomingLockBreakAuthorization(
  principal: EncounterAuthorizationPrincipal,
): HomingLockBreakAuthorization {
  validatePrincipal(principal);

  return {
    authorizedObserverIds: principal.roles.includes(
      HOMING_LOCK_BREAK_OBSERVER_ROLE,
    )
      ? [principal.subjectId]
      : [],
  };
}
