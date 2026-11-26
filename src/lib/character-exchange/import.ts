import { isRemovableModifier } from "@/modules/powers/domain/power-cost";
import type { IdentityData } from "@/lib/types/character";
import type { CharacterAsset } from "@/modules/character-assets";
import type { Power } from "@/modules/powers/domain/types";

export type ImportedPowerIdKind =
  | "power"
  | "effect"
  | "modifier"
  | "modifier-instance";

export type ImportedPowerIdFactory = (kind: ImportedPowerIdKind) => string;
export type ImportedPowerIdMap = Map<string, string>;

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
  powerIdMap: ImportedPowerIdMap = new Map(),
): Power[] {
  return powers.map((power) => remapPower(power, createId, powerIdMap));
}

export function remapImportedAssets(
  assets: CharacterAsset[] | undefined,
  powerIdMap: ImportedPowerIdMap,
): CharacterAsset[] | undefined {
  if (assets === undefined) return undefined;
  return structuredClone(assets).map((asset) => ({
    ...asset,
    ...(asset.linkedPowerIds === undefined
      ? {}
      : {
          linkedPowerIds: asset.linkedPowerIds.map(
            (powerId) => powerIdMap.get(powerId) ?? powerId,
          ),
        }),
  }));
}

function remapPower(
  power: Power,
  createId: ImportedPowerIdFactory,
  powerIdMap: ImportedPowerIdMap,
): Power {
  const { image: _image, ...portablePower } = structuredClone(power);
  const originalPowerId = portablePower.id;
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
    const modifierId = isRemovableModifier(instance)
      ? instance.modifierId
      : createId("modifier");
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

  const remappedPower = {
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
            remapPower(alternative, createId, powerIdMap),
          ),
        }),
  };
  powerIdMap.set(originalPowerId, remappedPower.id);
  return remappedPower;
}
