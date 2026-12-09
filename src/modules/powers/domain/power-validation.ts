import type { ActionType, Power, RangeType } from "./types";
import { getHandbookEffect } from "./handbook-effect-catalog";
import { doesModifierApplyToEffectDomain } from "./power-cost";
import { getPowerEffectProfile } from "./power-effect-profile";

export interface PowerReactionActionViolation {
  effectId: string;
  modifierIndex: number;
  path: string;
  action: ActionType;
}

export const isReactionActionCompatible = (action: ActionType): boolean =>
  action === "padrao" || action === "livre";

export const getPowerReactionActionViolations = (
  power: Power,
  powerIndex = 0,
): PowerReactionActionViolation[] => {
  return power.effects.flatMap((effect) => {
    const profile = getPowerEffectProfile(power, effect.id);
    const action =
      power.effectOptions?.[effect.id]?.action ?? profile.effect.action;

    if (isReactionActionCompatible(action)) return [];

    return power.modifiers.flatMap((instance, modifierIndex) => {
      if (instance.modifierId !== "reacao") return [];

      const targets = instance.appliesTo ?? instance.modifier.appliesTo;
      if (targets?.length && !targets.includes(effect.id)) return [];

      return [
        {
          effectId: effect.id,
          modifierIndex,
          path: `powers[${powerIndex}].modifiers[${modifierIndex}]`,
          action,
        },
      ];
    });
  });
};

export interface PowerReactionTriggerViolation {
  effectId: string;
  path: string;
}

export const getPowerReactionTriggerViolations = (
  power: Power,
  powerIndex = 0,
): PowerReactionTriggerViolation[] => {
  return power.effects.flatMap((effect) => {
    const profile = getPowerEffectProfile(power, effect.id);
    if (profile.action !== "reacao" || profile.reactionTrigger !== undefined) {
      return [];
    }

    return [
      {
        effectId: effect.id,
        path: `powers[${powerIndex}].effectOptions.${effect.id}.reactionTrigger`,
      },
    ];
  });
};

type UnresolvedLimit = "attack-profile" | "unknown-effect" | "conditional-effect" | "defense-profile";

type PowerLimitResult =
  | { status: "within" | "exceeded"; limit: number }
  | { status: "uncapped" }
  | { status: "not-evaluable"; reason: UnresolvedLimit };

export type PowerLimitEvaluation = PowerLimitResult & {
  effectId: string;
  path: string;
  rank: number;
  range: RangeType;
  attackTotal?: number;
};

// Deluxe Hero's Handbook pp. 25, 149, 156, 163, 169, 171, 173, 186, 188–191.
// The category displayed in the editor is not an attack or resistance rule.
const attackAndResistance = new Set(["aflicao", "dano", "enfraquecer", "mover-objeto", "nulificar"]);
const resistanceOnly = new Set(["ilusao", "leitura-mental"]);
const conditionalUse = new Set(["criar", "teleporte", "transformacao"]);

export function evaluatePowerEffectLimit(
  power: Pick<Power, "modifiers">,
  effectId: string,
  range: RangeType,
  rank: number,
  powerLevel: number,
): PowerLimitResult {
  const applies = (id: string) => power.modifiers.some(
    (item) => item.modifierId === id && doesModifierApplyToEffectDomain(item, effectId),
  );

  if (!getHandbookEffect(effectId)) {
    return { status: "not-evaluable", reason: "unknown-effect" };
  }

  if (effectId === "deflexao" && !applies("ataque")) {
    // The encounter caps the replacement defense using the protected
    // character's Toughness and both characters' PL (handbook p. 157).
    return { status: "not-evaluable", reason: "defense-profile" };
  }

  const isAttack = applies("ataque") || attackAndResistance.has(effectId);
  const isArea = applies("area");
  if (isAttack || resistanceOnly.has(effectId)) {
    // The Area modifier's geometric rank is not the effect rank rolled by
    // the encounter engine. Apply the cap to the rank actually being used.
    if (isArea || range === "percepcao" || (!isAttack && range !== "perto" && range !== "distancia")) {
      return { status: rank > powerLevel ? "exceeded" : "within", limit: powerLevel };
    }
    return { status: "not-evaluable", reason: "attack-profile" };
  }
  if (effectId === "cura" && range === "distancia" && !isArea) {
    return { status: "not-evaluable", reason: "attack-profile" };
  }
  if (conditionalUse.has(effectId) || applies("resistencia-alternativa")) {
    return { status: "not-evaluable", reason: "conditional-effect" };
  }
  // Protection, Growth and Enhanced Trait contribute to projected character
  // traits; their derived defense/attack/skill totals have their own limits.
  return { status: "uncapped" };
}

/** Construction can't certify an unknown effect. For known effects whose cap
 * depends on a later use or target, preserve the prior rank <= PL recipe
 * admission boundary; it does not by itself authorize any encounter use. */
export function inventionEffectNeedsReview(evaluation: PowerLimitEvaluation, powerLevel: number): boolean {
  return evaluation.status === "exceeded" ||
    (evaluation.status === "not-evaluable" &&
      (evaluation.reason === "unknown-effect" ||
        ((evaluation.reason === "conditional-effect" || evaluation.reason === "defense-profile") &&
          evaluation.rank > powerLevel)));
}

/** Purchased/projection totals only: transient circumstance bonuses do not buy ranks. */
export function attackEffectFitsPowerLevel(rank: number, attackBonus: number, powerLevel: number): boolean {
  return Number.isSafeInteger(rank) && rank >= 0 &&
    Number.isSafeInteger(attackBonus) && Number.isSafeInteger(rank + attackBonus) &&
    Number.isSafeInteger(2 * powerLevel) && Number.isInteger(powerLevel) && powerLevel >= 1 &&
    rank + attackBonus <= 2 * powerLevel;
}

export const getPowerLimitEvaluations = (
  power: Power,
  powerLevel: number,
  powerIndex = 0,
  getAttackBonus?: (power: Power, effectId: string, range: RangeType) => number | undefined,
): PowerLimitEvaluation[] => {
  const evaluate = (member: Power, memberPath: string) => member.effects.map((effect, effectIndex) => {
    const { rank, range } = getPowerEffectProfile(member, effect.id);
    const result = evaluatePowerEffectLimit(member, effect.id, range, rank, powerLevel);
    const bonus = result.status === "not-evaluable" && result.reason === "attack-profile"
      ? getAttackBonus?.(member, effect.id, range) : undefined;
    let combined: PowerLimitResult & { attackTotal?: number } = result;
    if (bonus !== undefined && Number.isSafeInteger(rank + bonus) &&
        Number.isSafeInteger(2 * powerLevel) && Number.isSafeInteger(powerLevel) && powerLevel > 0) {
      combined = {
        attackTotal: rank + bonus,
        status: attackEffectFitsPowerLevel(rank, bonus, powerLevel) ? "within" : "exceeded",
        limit: 2 * powerLevel,
      };
    }
    return {
      effectId: effect.id,
      path: memberPath + ".effects[" + effectIndex + "]",
      rank,
      range,
      ...combined,
    };
  });
  const path = "powers[" + powerIndex + "]";
  return [
    ...evaluate(power, path),
    ...(power.alternatives ?? []).flatMap((member, index) =>
      evaluate(member, path + ".alternatives[" + index + "]")),
  ];
};

export const checkPowerLimitDomain = (
  power: Power,
  powerLevel: number,
): boolean => {
  return getPowerLimitEvaluations(power, powerLevel).some(
    (evaluation) => evaluation.status === "exceeded",
  );
};
