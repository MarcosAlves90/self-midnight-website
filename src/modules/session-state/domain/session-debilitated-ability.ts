import type { SessionState } from "./types";

export type DebilitatedAbilityId =
  | "FOR"
  | "VIG"
  | "AGI"
  | "DES"
  | "LUT"
  | "INT"
  | "PRO"
  | "PRE";

export const DEBILITATED_ABILITY_IDS = [
  "FOR",
  "VIG",
  "AGI",
  "DES",
  "LUT",
  "INT",
  "PRO",
  "PRE",
] as const satisfies readonly DebilitatedAbilityId[];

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

  return DEBILITATED_ABILITY_IDS.filter((abilityId) =>
    conditions.some(
      (condition) =>
        getDebilitatedAbilityId(condition.conditionId) === abilityId,
    ),
  );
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
