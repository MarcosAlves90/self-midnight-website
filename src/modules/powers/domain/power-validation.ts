import type { Power, RangeType } from "./types";
import { getPowerEffectProfile } from "./power-effect-profile";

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
