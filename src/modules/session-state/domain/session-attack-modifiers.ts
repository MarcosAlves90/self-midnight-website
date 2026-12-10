import { getEnhancedTraitRank } from "../../power-uses/domain/enhanced-trait-session";
import { getFavoredEnvironmentBonus } from "./favored-environment-stance";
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
  request: Pick<SessionAttackModifierRequest, "attackerId" | "range" | "checkTrait">,
): readonly CheckModifier[] {
  const ability = getAttackAbility(request.range);
  if (ability === undefined) return [];

  const weakened = getWeakenedAbilityRankLoss(
    getWeakenedTraitPoints(session, request.attackerId, ability.id),
  );
  const enhanced = getEnhancedTraitRank(session, request.attackerId, "ability", ability.id);
  return [
    ...(weakened === 0 ? [] : [{ label: `${ability.label} enfraquecida`, value: -weakened }]),
    ...(enhanced === 0 ? [] : [{ label: enhanced > 0 ? "Característica Aumentada" : "Característica Diminuída", value: enhanced }]),
  ];
}

export function collectSessionTargetProneModifiers(
  session: SessionState,
  request: Pick<SessionAttackModifierRequest, "targetId" | "range" | "adjacent">,
): readonly CheckModifier[] {
  if (!hasProneCondition(session, request.targetId)) return [];
  if (request.range === "close") {
    const protectedTarget = request.adjacent === true &&
      session.participants[request.targetId]?.proneFighting === true;
    return protectedTarget ? [] : [{ ...PRONE_TARGET_CLOSE_MODIFIER }];
  }
  return request.range === "ranged" ? [{ ...PRONE_TARGET_RANGED_MODIFIER }] : [];
}

function collectSessionAttackerConditionModifiers(
  session: SessionState,
  request: Pick<SessionAttackModifierRequest, "attackerId" | "range" | "checkTrait">,
): readonly CheckModifier[] {
  if (request.range === "other") return [];
  const attacker = session.participants[request.attackerId];
  return [
    ...collectSessionConditionModifiers(attacker?.conditions ?? [], "ataque", request.checkTrait),
    ...getInspirationModifier(session, request.attackerId),
    ...(request.range === "close" && attacker?.proneFighting !== true && hasProneCondition(session, request.attackerId)
      ? [{ ...PRONE_ATTACKER_CLOSE_MODIFIER }]
      : []),
  ];
}

export function collectSessionAttackConditionModifiers(
  session: SessionState,
  request: SessionAttackModifierRequest,
): readonly CheckModifier[] {
  return [
    ...collectSessionAttackerConditionModifiers(session, request),
    ...collectSessionTargetProneModifiers(session, request),
  ];
}

export function collectSessionSharedAttackModifiers(
  session: SessionState,
  request: Pick<SessionAttackModifierRequest, "attackerId" | "range" | "checkTrait">,
): readonly CheckModifier[] {
  const environment = getFavoredEnvironmentBonus(session, request.attackerId, "attack");
  return [
    ...(environment ? [{ label: "Ambiente Favorito", value: environment }] : []),
    ...collectSessionAttackAbilityModifiers(session, request),
    ...collectSessionAttackerConditionModifiers(session, request),
  ];
}

export function collectSessionAttackModifiers(
  session: SessionState,
  request: SessionAttackModifierRequest,
): readonly CheckModifier[] {
  return [
    ...collectSessionSharedAttackModifiers(session, request),
    ...collectSessionTargetProneModifiers(session, request),
  ];
}
