import { getPowerEffectProfile, type Power } from "../../powers";

export type BasicPersonalFormSource =
  | { powerId: string; effectId: "morfar"; rank: 1; alternateAppearance: string }
  | { powerId: string; effectId: "intangibilidade"; rank: 1 | 2 };

export function parseAlternateAppearance(input: unknown): string | undefined {
  if (typeof input !== "string") return;
  const value = input.trim();
  if (!value || value.length > 80 || /[\p{Cc}\p{Cf}]/u.test(value)) return;
  return value;
}

/** Deluxe pp.166–167 and 170–171. Form is never inferred from a title or description. */
export function readBasicPersonalFormSource(power: Power): BasicPersonalFormSource | undefined {
  const id = power.effects[0]?.id;
  if ((id !== "morfar" && id !== "intangibilidade") || power.effects.length !== 1 ||
      power.modifiers.length || power.alternatives?.length || power.primaryArrangementName !== undefined ||
      Object.keys(power.effectOptions ?? {}).some((key) => key !== id)) return;
  const options = power.effectOptions?.[id];
  if (Object.keys(options ?? {}).some((key) => key !== "rank" && (id !== "morfar" || key !== "alternateAppearance"))) return;
  try {
    const profile = getPowerEffectProfile(power, id);
    if (profile.action !== "livre" || profile.range !== "pessoal" || profile.duration !== "sustentado") return;
    if (id === "morfar" && profile.rank === 1) {
      const appearance = parseAlternateAppearance(options?.alternateAppearance);
      if (appearance) return { powerId: power.id, effectId: id, rank: 1, alternateAppearance: appearance };
    } else if (id === "intangibilidade" && (profile.rank === 1 || profile.rank === 2)) {
      return { powerId: power.id, effectId: id, rank: profile.rank };
    }
  } catch {
    // Corrupt or unsupported combinations stay unavailable.
  }
}

/** Rank 2 protects against confirmed physical direct Damage; Area still works.
 * For rank 1, exiting a restraint requires separate verified permeability.
 */
export function classifyBasicInsubstantialDamage(
  form: BasicPersonalFormSource | undefined,
  attack: { nature: "physical" | "energy" | "unknown"; area: boolean; affectsInsubstantial: 0 | 1 | 2 },
): "normal" | "immune" | "half" | "needs-confirmation" {
  if (!form || form.effectId !== "intangibilidade" || form.rank === 1 || attack.area) return "normal";
  if (attack.nature === "energy" || attack.affectsInsubstantial === 2) return "normal";
  if (attack.nature === "unknown") return "needs-confirmation";
  return attack.affectsInsubstantial === 1 ? "half" : "immune";
}
