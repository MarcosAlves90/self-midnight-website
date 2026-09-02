import type { Power, RangeType } from "./types";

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
    const opts = power.effectOptions?.[effect.id] ?? {};
    const rank = opts.rank ?? power.rank;
    const range = opts.range ?? effect.range;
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
