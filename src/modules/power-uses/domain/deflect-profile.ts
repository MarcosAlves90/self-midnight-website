import { getPowerEffectProfile, type Power } from "../../powers";

export interface DeflectSource {
  powerId: string;
  rank: number;
}

export interface ActiveDeflect extends DeflectSource {
  targetId: string;
  powerLevel: number;
  startedRound: number;
}

export function readBasicDeflectSource(power: Power): DeflectSource | undefined {
  const effectId = "deflexao";
  if (power.effects.length !== 1 || power.effects[0].id !== effectId || power.modifiers.length ||
      power.alternatives?.length || power.primaryArrangementName !== undefined ||
      Object.entries(power.effectOptions ?? {}).some(([key, opts]) =>
        key !== effectId || Object.keys(opts ?? {}).some((field) => field !== "rank"))) return;
  try {
    const profile = getPowerEffectProfile(power, effectId);
    if (profile.action === "padrao" && profile.range === "distancia" && profile.duration === "instantaneo" &&
        Number.isSafeInteger(profile.rank) && profile.rank > 0)
      return { powerId: power.id, rank: profile.rank };
  } catch { /* Unsupported source. */ }
}

/** Deflect p.157 replaces an active defense; p.25 supplies the active-defense/Toughness cap.
 * The supported encounter profile does not bypass either the user's or ward's NP cap.
 */
export function capDeflectRank(source: number, sourcePL: number, wardPL: number, toughness: number) {
  if (![source, sourcePL, wardPL, toughness].every(Number.isSafeInteger) || source < 1 || sourcePL < 1 || wardPL < 1)
    throw new Error("Deflexão exige graduação, Resistência e Nível de Poder verificáveis.");
  return Math.min(source, Math.min(sourcePL, wardPL) * 2 - toughness);
}

export function cloneActiveDeflect(value?: ActiveDeflect): ActiveDeflect | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).length !== 5 ||
      !["powerId", "rank", "targetId", "powerLevel", "startedRound"].every((key) => Object.hasOwn(value, key)) ||
      typeof value.powerId !== "string" || !value.powerId.trim() ||
      typeof value.targetId !== "string" || !value.targetId.trim() ||
      ![value.rank, value.powerLevel, value.startedRound].every((rank) => Number.isSafeInteger(rank) && rank >= 1))
    throw new Error("Registro de Deflexão inválido.");
  return { powerId: value.powerId, rank: value.rank, targetId: value.targetId,
    powerLevel: value.powerLevel, startedRound: value.startedRound };
}
