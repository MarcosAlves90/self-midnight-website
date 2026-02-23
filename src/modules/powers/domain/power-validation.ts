import { Power } from "./types";

export const checkPowerLimitDomain = (
  power: Power,
  powerLevel: number,
): boolean => {
  return power.effects.some((effect) => {
    const opts = power.effectOptions?.[effect.id] || {};
    const effectRank = opts.rank ?? power.rank;
    const hasAttack = effect.range !== "percepcao";
    const maxRank = hasAttack ? powerLevel * 2 : powerLevel;
    return effectRank > maxRank;
  });
};
