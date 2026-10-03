import { getWeakenedTraitPoints } from "./session-state";
import { getWeakenedAbilityRankLoss } from "./weakened-ability-rank-loss";
import {
  ABILITY_IDS,
  type AbilityId,
  type BaseAbilityRankSnapshot,
} from "./ability-rank-snapshot";
import type { SessionState } from "./types";

export type DebilitatedAbilityId = AbilityId;

export const DEBILITATED_ABILITY_IDS = ABILITY_IDS;

export const DEBILITATED_CONDITION_IDS = [
  "debilitated-strength",
  "debilitated-stamina",
  "debilitated-agility",
  "debilitated-dexterity",
  "debilitated-fighting",
  "debilitated-intellect",
  "debilitated-awareness",
  "debilitated-presence",
] as const;

type DebilitatedConditionId = (typeof DEBILITATED_CONDITION_IDS)[number];

const DEBILITATED_ABILITY_BY_CONDITION: Readonly<
  Record<DebilitatedConditionId, DebilitatedAbilityId>
> = {
  "debilitated-strength": "FOR",
  "debilitated-stamina": "VIG",
  "debilitated-agility": "AGI",
  "debilitated-dexterity": "DES",
  "debilitated-fighting": "LUT",
  "debilitated-intellect": "INT",
  "debilitated-awareness": "PRO",
  "debilitated-presence": "PRE",
};

export type SessionAbilityRankProjection =
  | {
      abilityId: DebilitatedAbilityId;
      status: "known";
      baseRank: number;
      /** Raw lost power points, not the ability-rank penalty. */
      weakenedPoints: number;
      effectiveRank: number;
      debilitated: boolean;
    }
  | {
      abilityId: DebilitatedAbilityId;
      status: "unavailable";
      reason: "missing-base-snapshot";
    };

export function getSessionAbilityRankProjection(
  session: SessionState,
  participantId: string,
  abilityId: DebilitatedAbilityId,
): SessionAbilityRankProjection {
  const snapshot: BaseAbilityRankSnapshot | undefined =
    session.participants[participantId]?.baseAbilityRanks;
  const baseRank = snapshot?.[abilityId];
  if (baseRank === undefined) {
    return {
      abilityId,
      status: "unavailable",
      reason: "missing-base-snapshot",
    };
  }

  const weakenedPoints = getWeakenedTraitPoints(
    session,
    participantId,
    abilityId,
  );
  const effectiveRank = baseRank - getWeakenedAbilityRankLoss(weakenedPoints);
  return {
    abilityId,
    status: "known",
    baseRank,
    weakenedPoints,
    effectiveRank,
    debilitated: effectiveRank < -5,
  };
}

export function getSessionAbilityRankProjections(
  session: SessionState,
  participantId: string,
): readonly SessionAbilityRankProjection[] {
  return DEBILITATED_ABILITY_IDS.map((abilityId) =>
    getSessionAbilityRankProjection(session, participantId, abilityId),
  );
}

export function getDebilitatedAbilityId(
  conditionId: unknown,
): DebilitatedAbilityId | undefined {
  if (
    typeof conditionId !== "string" ||
    !Object.prototype.hasOwnProperty.call(
      DEBILITATED_ABILITY_BY_CONDITION,
      conditionId,
    )
  ) {
    return undefined;
  }

  return DEBILITATED_ABILITY_BY_CONDITION[
    conditionId as DebilitatedConditionId
  ];
}

export function isDebilitatedCondition(conditionId: unknown): boolean {
  return getDebilitatedAbilityId(conditionId) !== undefined;
}

export function getSessionDebilitatedAbilityIds(
  session: SessionState,
  participantId: string,
): DebilitatedAbilityId[] {
  const conditions = session.participants[participantId]?.conditions ?? [];

  return DEBILITATED_ABILITY_IDS.filter((abilityId) => {
    const explicit = conditions.some(
      (condition) =>
        getDebilitatedAbilityId(condition.conditionId) === abilityId,
    );
    const projection = getSessionAbilityRankProjection(
      session,
      participantId,
      abilityId,
    );
    return (
      explicit || (projection.status === "known" && projection.debilitated)
    );
  });
}

export function hasSessionDebilitatedAbility(
  session: SessionState,
  participantId: string,
  abilityId: DebilitatedAbilityId,
): boolean {
  return getSessionDebilitatedAbilityIds(session, participantId).includes(
    abilityId,
  );
}
