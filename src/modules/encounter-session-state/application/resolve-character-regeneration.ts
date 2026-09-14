import type { CharacterDocument } from "@/lib/types/character";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
} from "@/modules/powers";
import type { RegenerationProfile } from "@/modules/session-state";

export const REGENERATION_EFFECT_ID = "regeneracao" as const;
export const REGENERATION_PERSISTENT_MODIFIER_ID = "persistente" as const;

function modifierAppliesToEffect(power: Power, effectId: string): boolean {
  return power.modifiers.some((instance) => {
    const targets = instance.appliesTo ?? instance.modifier.appliesTo;
    const applies =
      targets === undefined ||
      targets.length === 0 ||
      targets.includes(effectId);
    return (
      applies && instance.modifierId !== REGENERATION_PERSISTENT_MODIFIER_ID
    );
  });
}

function compareProfiles(
  left: RegenerationProfile,
  right: RegenerationProfile,
): number {
  if (left.rank !== right.rank) return right.rank - left.rank;
  if (left.powerId === right.powerId) return 0;
  return left.powerId < right.powerId ? -1 : 1;
}

export function resolveCharacterRegeneration(
  character: Pick<CharacterDocument, "powers">,
): RegenerationProfile | undefined {
  const candidates: RegenerationProfile[] = [];

  for (const power of character.powers) {
    if (modifierAppliesToEffect(power, REGENERATION_EFFECT_ID)) continue;
    const persistentApplications = countModifierApplications(
      power.modifiers,
      REGENERATION_EFFECT_ID,
      REGENERATION_PERSISTENT_MODIFIER_ID,
    );
    if (persistentApplications > 1) continue;
    const effect = power.effects.find(
      (candidate) => candidate.id === REGENERATION_EFFECT_ID,
    );
    if (effect === undefined) continue;

    const profile = getPowerEffectProfile(power, effect.id);
    if (
      profile.rank <= 0 ||
      profile.action !== "nenhuma" ||
      profile.range !== "pessoal" ||
      profile.duration !== "permanente"
    ) {
      continue;
    }
    candidates.push({
      powerId: power.id,
      effectId: profile.effectId,
      rank: profile.rank,
      ...(persistentApplications === 0 ? {} : { persistent: true }),
    });
  }

  return candidates.sort(compareProfiles)[0];
}
