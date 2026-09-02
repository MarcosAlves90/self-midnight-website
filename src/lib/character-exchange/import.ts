import type { IdentityData } from "@/lib/types/character";
import type { Power } from "@/modules/powers/domain/types";

export type ImportedPowerIdKind =
  | "power"
  | "effect"
  | "modifier"
  | "modifier-instance";

export type ImportedPowerIdFactory = (kind: ImportedPowerIdKind) => string;

export function sanitizeImportedIdentity(identity: IdentityData): IdentityData {
  return {
    name: identity.name,
    heroName: identity.heroName,
    alternateIdentity: identity.alternateIdentity,
    gender: identity.gender,
    age: identity.age,
    height: identity.height,
    weight: identity.weight,
    eyes: identity.eyes,
    hair: identity.hair,
    groupAffiliation: identity.groupAffiliation,
    baseOfOperations: identity.baseOfOperations,
    powerOrigin: identity.powerOrigin,
    motivation: identity.motivation,
    placeOfBirth: identity.placeOfBirth,
    occupation: identity.occupation,
    favoriteColor: identity.favoriteColor,
    ...(identity.profileImage === undefined
      ? {}
      : { profileImage: identity.profileImage }),
    ...(identity.imagePosition === undefined
      ? {}
      : { imagePosition: identity.imagePosition }),
    history: identity.history,
    complications: identity.complications.map(({ id, name, description }) => ({
      id,
      name,
      description,
    })),
  };
}

export function remapImportedPowers(
  powers: Power[],
  createId: ImportedPowerIdFactory,
): Power[] {
  return powers.map((power) => remapPower(power, createId));
}

function remapPower(power: Power, createId: ImportedPowerIdFactory): Power {
  const { image: _image, ...portablePower } = structuredClone(power);
  const effectIds = new Map(
    portablePower.effects.map((effect) => [effect.id, createId("effect")]),
  );
  const remapEffectReferences = (ids?: string[]) =>
    ids?.map((id) => effectIds.get(id) ?? id);

  const effects = portablePower.effects.map((effect) => ({
    ...effect,
    id: effectIds.get(effect.id)!,
  }));
  const modifiers = portablePower.modifiers.map((instance) => {
    const modifierId = createId("modifier");
    return {
      ...instance,
      id: createId("modifier-instance"),
      modifierId,
      ...(instance.appliesTo === undefined
        ? {}
        : { appliesTo: remapEffectReferences(instance.appliesTo) }),
      modifier: {
        ...instance.modifier,
        id: modifierId,
        ...(instance.modifier.appliesTo === undefined
          ? {}
          : {
              appliesTo: remapEffectReferences(instance.modifier.appliesTo),
            }),
      },
    };
  });

  return {
    ...portablePower,
    id: createId("power"),
    effects,
    modifiers,
    ...(portablePower.effectOptions === undefined
      ? {}
      : {
          effectOptions: Object.fromEntries(
            Object.entries(portablePower.effectOptions).map(
              ([effectId, options]) => [
                effectIds.get(effectId) ?? effectId,
                options,
              ],
            ),
          ),
        }),
    ...(portablePower.alternatives === undefined
      ? {}
      : {
          alternatives: portablePower.alternatives.map((alternative) =>
            remapPower(alternative, createId),
          ),
        }),
  };
}
