import type { CharacterDocument } from "@/lib/types/character";
import {
  countModifierApplications,
  getPowerEffectProfile,
  type Power,
} from "@/modules/powers";
import type { RegenerationProfile } from "@/modules/session-state";

export const REGENERATION_EFFECT_ID = "regeneracao" as const;
export const REGENERATION_PERSISTENT_MODIFIER_ID = "persistente" as const;
export const REGENERATION_SOURCE_MODIFIER_ID = "fonte" as const;

function modifierTargetsEffect(
  instance: Power["modifiers"][number],
  effectId: string,
): boolean {
  const targets = instance.appliesTo ?? instance.modifier.appliesTo;
  return (
    targets === undefined ||
    targets.length === 0 ||
    targets.includes(effectId)
  );
}

function modifierAppliesToEffect(power: Power, effectId: string): boolean {
  return power.modifiers.some((instance) => {
    const applies = modifierTargetsEffect(instance, effectId);
    return (
      applies &&
      instance.modifierId !== REGENERATION_PERSISTENT_MODIFIER_ID &&
      instance.modifierId !== REGENERATION_SOURCE_MODIFIER_ID
    );
  });
}

function getRegenerationSource(
  power: Power,
  effectId: string,
  applications: number,
): string | undefined {
  if (applications === 0) return undefined;
  const instance = power.modifiers.find(
    (candidate) =>
      candidate.modifierId === REGENERATION_SOURCE_MODIFIER_ID &&
      modifierTargetsEffect(candidate, effectId),
  );
  const source = instance?.options?.source;
  if (typeof source !== "string" || source.trim() === "") {
    throw new Error("regeneration source must be a non-empty string");
  }
  return source.trim();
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
    const sourceApplications = countModifierApplications(
      power.modifiers,
      REGENERATION_EFFECT_ID,
      REGENERATION_SOURCE_MODIFIER_ID,
    );
    if (sourceApplications > 1) continue;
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
    const source = getRegenerationSource(
      power,
      REGENERATION_EFFECT_ID,
      sourceApplications,
    );
    candidates.push({
      powerId: power.id,
      effectId: profile.effectId,
      rank: profile.rank,
      ...(persistentApplications === 0 ? {} : { persistent: true }),
      ...(source === undefined ? {} : { source }),
    });
  }

  return candidates.sort(compareProfiles)[0];
}
