import { ABILITY_IDS, type AbilityId } from "./ability-rank-snapshot";
import type { SessionState } from "./types";

export type AbsentAbilityId = AbilityId;

export const ABSENT_ABILITY_IDS = ABILITY_IDS;

function isKnownAbsentAbilityId(value: unknown): value is AbsentAbilityId {
  return (
    typeof value === "string" &&
    ABSENT_ABILITY_IDS.includes(value as AbsentAbilityId)
  );
}

function validateAbsentAbilityIds(
  absentAbilities: readonly AbsentAbilityId[],
): void {
  if (!Array.isArray(absentAbilities)) {
    throw new Error("absent abilities must be a list");
  }

  const seen = new Set<AbsentAbilityId>();
  for (const abilityId of absentAbilities) {
    if (!isKnownAbsentAbilityId(abilityId)) {
      throw new Error("absent abilities contain an unknown ability");
    }
    if (seen.has(abilityId)) {
      throw new Error("absent abilities must not contain duplicates");
    }
    seen.add(abilityId);
  }
}

export function cloneAbsentAbilityIds(
  absentAbilities: readonly AbsentAbilityId[] | undefined,
): readonly AbsentAbilityId[] | undefined {
  if (absentAbilities === undefined) return undefined;
  validateAbsentAbilityIds(absentAbilities);
  const selected = new Set(absentAbilities);
  return ABSENT_ABILITY_IDS.filter((abilityId) => selected.has(abilityId));
}

export function areAbsentAbilityIdsEqual(
  first: readonly AbsentAbilityId[] | undefined,
  second: readonly AbsentAbilityId[] | undefined,
): boolean {
  const firstClone = cloneAbsentAbilityIds(first);
  const secondClone = cloneAbsentAbilityIds(second);
  if (firstClone === undefined || secondClone === undefined) {
    return firstClone === secondClone;
  }
  return (
    firstClone.length === secondClone.length &&
    firstClone.every((abilityId, index) => abilityId === secondClone[index])
  );
}

export function getSessionAbsentAbilityIds(
  session: SessionState,
  participantId: string,
): readonly AbsentAbilityId[] {
  return (
    cloneAbsentAbilityIds(
      session.participants[participantId]?.absentAbilities,
    ) ?? []
  );
}

export function hasSessionAbsentAbility(
  session: SessionState,
  participantId: string,
  abilityId: AbsentAbilityId,
): boolean {
  if (!isKnownAbsentAbilityId(abilityId)) return false;
  return getSessionAbsentAbilityIds(session, participantId).includes(abilityId);
}
