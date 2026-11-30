import { isCharacterSizeRank } from "../../encounter-state/domain/character-size";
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

export interface PersonalSizeSnapshot extends ActivePersonalSizeSource {
  normalSizeRank: number;
}

export function clonePersonalSizeSnapshot(
  snapshot: PersonalSizeSnapshot | undefined,
): PersonalSizeSnapshot | undefined {
  if (snapshot === undefined) return undefined;
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot) ||
      Object.keys(snapshot).length !== 5 ||
      !["powerId", "effect", "rank", "maintainedRound", "normalSizeRank"].every((key) => Object.hasOwn(snapshot, key)) ||
      typeof snapshot.powerId !== "string" || !snapshot.powerId.trim() || snapshot.powerId.length > 200 ||
      (snapshot.effect !== "crescimento" && snapshot.effect !== "encolhimento") ||
      !Number.isSafeInteger(snapshot.rank) || snapshot.rank < 1 ||
      !Number.isSafeInteger(snapshot.maintainedRound) || snapshot.maintainedRound < 1 ||
      !isCharacterSizeRank(snapshot.normalSizeRank)) throw new Error("Registro de tamanho ativo inválido.");
  return {
    powerId: snapshot.powerId, effect: snapshot.effect, rank: snapshot.rank,
    maintainedRound: snapshot.maintainedRound, normalSizeRank: snapshot.normalSizeRank,
  };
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
