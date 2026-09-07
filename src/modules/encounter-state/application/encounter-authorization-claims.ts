export const ENCOUNTER_ROLES_CLAIM = "encounterRoles" as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

export function extractEncounterRolesFromClaims(
  claims: unknown,
): readonly string[] {
  if (!isRecord(claims)) return [];

  const roles = claims[ENCOUNTER_ROLES_CLAIM];
  if (!Array.isArray(roles) || !roles.every(isNonEmptyString)) return [];

  return [...roles];
}
