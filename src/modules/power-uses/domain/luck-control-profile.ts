import { getPowerEffectProfile, type Power } from "../../powers";

/** The p.167 Bestow option is selected explicitly. Other choices need their own reaction evidence. */
export function isBasicBestowLuckControl(power: Power): boolean {
  const effectId = "controle-sorte";
  if (power.effects.length !== 1 || power.effects[0].id !== effectId || power.modifiers.length ||
      power.alternatives?.length || power.primaryArrangementName !== undefined ||
      Object.keys(power.effectOptions ?? {}).length !== 1) return false;
  const options = power.effectOptions?.[effectId];
  if (!options || options.luckControlOption !== "bestow" ||
      Object.keys(options).some((key) => key !== "luckControlOption" && key !== "rank")) return false;
  try {
    const profile = getPowerEffectProfile(power, effectId);
    return profile.rank === 1 && profile.action === "reacao" && profile.range === "percepcao" && profile.duration === "instantaneo";
  } catch { return false; }
}

export interface LuckBestowReceipt { round: number; recipients: readonly string[] }

export function cloneLuckBestowReceipt(value?: LuckBestowReceipt): LuckBestowReceipt | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 2 ||
      !Object.hasOwn(value, "round") || !Object.hasOwn(value, "recipients") ||
      !Number.isSafeInteger(value.round) || value.round < 1 || !Array.isArray(value.recipients) ||
      value.recipients.length < 1 || value.recipients.length > 100 ||
      value.recipients.some((id) => typeof id !== "string" || !id.trim() || id.length > 250) ||
      new Set(value.recipients).size !== value.recipients.length) throw new Error("Recibo de Controle de Sorte inválido.");
  return { round: value.round, recipients: [...value.recipients] };
}
