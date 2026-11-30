import { getInspirationModifier } from "./fortune-scene";
import type {
  CheckModifier,
  CheckTrait,
} from "../../check-resolution/domain/types";
import { isProneCondition } from "./condition-implications";
import { collectSessionConditionModifiers } from "./session-condition-modifiers";
import { getWeakenedTraitPoints } from "./session-state";
import { getWeakenedAbilityRankLoss } from "./weakened-ability-rank-loss";
import type { SessionState } from "./types";

export type SessionAttackRange = "close" | "ranged" | "other";

export interface SessionAttackModifierRequest {
  attackerId: string;
  targetId: string;
  range: SessionAttackRange;
  checkTrait?: CheckTrait;
  /** Confirmed for the actual attack, not inferred from the Close range category. */
  adjacent?: boolean;
}

const PRONE_ATTACKER_CLOSE_MODIFIER: CheckModifier = {
  label: "Caído: ataque corpo a corpo",
  value: -5,
};

const PRONE_TARGET_CLOSE_MODIFIER: CheckModifier = {
  label: "Alvo caído: ataque corpo a corpo",
  value: 5,
};

const PRONE_TARGET_RANGED_MODIFIER: CheckModifier = {
  label: "Alvo caído: ataque à distância",
  value: -5,
};

const ATTACK_ABILITY_BY_RANGE = {
  close: { id: "LUT", label: "Luta" },
  ranged: { id: "DES", label: "Destreza" },
} as const;

type AttackAbility =
  (typeof ATTACK_ABILITY_BY_RANGE)[keyof typeof ATTACK_ABILITY_BY_RANGE];

function getAttackAbility(
  range: SessionAttackRange,
): AttackAbility | undefined {
  if (range === "close") return ATTACK_ABILITY_BY_RANGE.close;
  if (range === "ranged") return ATTACK_ABILITY_BY_RANGE.ranged;
  return undefined;
}

function hasProneCondition(
  session: SessionState,
  participantId: string,
): boolean {
  return (
    session.participants[participantId]?.conditions.some((condition) =>
      isProneCondition(condition.conditionId),
    ) ?? false
  );
}

export function collectSessionAttackAbilityModifiers(
  session: SessionState,
  request: SessionAttackModifierRequest,
): readonly CheckModifier[] {
  const ability = getAttackAbility(request.range);
  if (ability === undefined) return [];

  const weakened = getWeakenedAbilityRankLoss(
    getWeakenedTraitPoints(session, request.attackerId, ability.id),
  );
  return weakened === 0
    ? []
    : [{ label: `${ability.label} enfraquecida`, value: -weakened }];
}

export function collectSessionAttackConditionModifiers(
  session: SessionState,
  request: SessionAttackModifierRequest,
): readonly CheckModifier[] {
  if (request.range === "other") {
    return [];
  }

  const attackerIsProne = hasProneCondition(session, request.attackerId);
  const targetIsProne = hasProneCondition(session, request.targetId);
  const attackerConditionModifiers = [
    ...collectSessionConditionModifiers(
      session.participants[request.attackerId]?.conditions ?? [], "ataque", request.checkTrait,
    ),
    ...getInspirationModifier(session, request.attackerId),
  ];

  if (request.range === "close") {
    const attackerFightsProne = session.participants[request.attackerId]?.proneFighting === true;
    const protectedProneTarget = request.adjacent === true &&
      session.participants[request.targetId]?.proneFighting === true;
    return [
      ...attackerConditionModifiers,
      ...(attackerIsProne && !attackerFightsProne ? [{ ...PRONE_ATTACKER_CLOSE_MODIFIER }] : []),
      ...(targetIsProne && !protectedProneTarget ? [{ ...PRONE_TARGET_CLOSE_MODIFIER }] : []),
    ];
  }

  return [
    ...attackerConditionModifiers,
    ...(targetIsProne ? [{ ...PRONE_TARGET_RANGED_MODIFIER }] : []),
  ];
}

export function collectSessionAttackModifiers(
  session: SessionState,
  request: SessionAttackModifierRequest,
): readonly CheckModifier[] {
  return [
    ...collectSessionAttackAbilityModifiers(session, request),
    ...collectSessionAttackConditionModifiers(session, request),
  ];
}
