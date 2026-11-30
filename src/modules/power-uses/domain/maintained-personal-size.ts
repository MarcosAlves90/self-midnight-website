import { getPowerEffectProfile, type Power } from "../../powers";
import type { PersonalSizeEffect } from "./personal-size-profile";

export interface PersonalSizeSource {
  powerId: string;
  effect: PersonalSizeEffect;
  rank: number;
}

export interface ActivePersonalSizeSource extends PersonalSizeSource {
  maintainedRound: number;
}

/** Only an independent, unmodified personal sustained profile is certified. */
export function readBasicPersonalSizeSource(power: Power): PersonalSizeSource | undefined {
  const effect = power.effects[0]?.id;
  if ((effect !== "crescimento" && effect !== "encolhimento") ||
    power.effects.length !== 1 || power.modifiers.length !== 0 ||
    power.alternatives?.length || power.primaryArrangementName !== undefined ||
    Object.entries(power.effectOptions ?? {}).some(([effectId, options]) =>
      effectId !== effect || Object.keys(options ?? {}).some((key) => key !== "rank"))) return;
  try {
    const profile = getPowerEffectProfile(power, effect);
    if (profile.action !== "livre" || profile.range !== "pessoal" || profile.duration !== "sustentado" ||
      !Number.isSafeInteger(profile.rank) || profile.rank < 1) return;
    return { powerId: power.id, effect, rank: profile.rank };
  } catch {
    return;
  }
}

export function hasActivePersonalSizeSource(
  source: ActivePersonalSizeSource | undefined,
  options: Readonly<{ currentRound: number; sourceReady: boolean; completedOwnRound?: number }>,
): source is ActivePersonalSizeSource {
  return source !== undefined &&
    options.sourceReady &&
    Number.isSafeInteger(source.maintainedRound) &&
    source.maintainedRound > 0 &&
    source.maintainedRound <= options.currentRound &&
    options.currentRound <= source.maintainedRound + 1 &&
    (options.completedOwnRound === undefined || source.maintainedRound >= options.completedOwnRound);
}
