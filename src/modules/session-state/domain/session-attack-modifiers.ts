import type {
  CheckModifier,
  CheckTrait,
} from "../../check-resolution/domain/types";
import { isProneCondition } from "./condition-implications";
import { collectSessionConditionModifiers } from "./session-condition-modifiers";
import type { SessionState } from "./types";

export type SessionAttackRange = "close" | "ranged" | "other";

export interface SessionAttackModifierRequest {
  attackerId: string;
  targetId: string;
  range: SessionAttackRange;
  checkTrait?: CheckTrait;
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

export function collectSessionAttackConditionModifiers(
  session: SessionState,
  request: SessionAttackModifierRequest,
): readonly CheckModifier[] {
  if (request.range === "other") {
    return [];
  }

  const attackerIsProne = hasProneCondition(session, request.attackerId);
  const targetIsProne = hasProneCondition(session, request.targetId);
  const attackerConditionModifiers = collectSessionConditionModifiers(
    session.participants[request.attackerId]?.conditions ?? [],
    "ataque",
    request.checkTrait,
  );

  if (request.range === "close") {
    return [
      ...attackerConditionModifiers,
      ...(attackerIsProne ? [{ ...PRONE_ATTACKER_CLOSE_MODIFIER }] : []),
      ...(targetIsProne ? [{ ...PRONE_TARGET_CLOSE_MODIFIER }] : []),
    ];
  }

  return [
    ...attackerConditionModifiers,
    ...(targetIsProne ? [{ ...PRONE_TARGET_RANGED_MODIFIER }] : []),
  ];
}
