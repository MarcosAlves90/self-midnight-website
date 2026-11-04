import type { ActionType, Power, RangeType } from "./types";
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

export interface PowerLimitEvaluation {
  effectId: string;
  path: string;
  rank: number;
  range: RangeType;
  limit?: number;
  status: "within" | "exceeded" | "not-evaluable";
}

export const getPowerLimitEvaluations = (
  power: Power,
  powerLevel: number,
  powerIndex = 0,
): PowerLimitEvaluation[] => {
  return power.effects.map((effect, effectIndex) => {
    const profile = getPowerEffectProfile(power, effect.id);
    const rank = profile.rank;
    const range = profile.range;
    const path = `powers[${powerIndex}].effects[${effectIndex}]`;

    if (effect.category === "ataque" && range !== "percepcao") {
      return {
        effectId: effect.id,
        path,
        rank,
        range,
        status: "not-evaluable",
      };
    }

    const limit = powerLevel;

    return {
      effectId: effect.id,
      path,
      rank,
      range,
      limit,
      status: rank > limit ? "exceeded" : "within",
    };
  });
};

export const checkPowerLimitDomain = (
  power: Power,
  powerLevel: number,
): boolean => {
  return getPowerLimitEvaluations(power, powerLevel).some(
    (evaluation) => evaluation.status === "exceeded",
  );
};
