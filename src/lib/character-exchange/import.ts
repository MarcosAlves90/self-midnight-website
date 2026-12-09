import { createPowerReferences, rekeyPower, type PowerReferences, type PowerIdFactory } from "./power-keys";
import type { IdentityData } from "@/lib/types/character";
import type { CharacterAsset } from "@/modules/character-assets";
import type { Power } from "@/modules/powers/domain/types";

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
  createId: PowerIdFactory,
  references: PowerReferences = createPowerReferences(),
): Power[] {
  return powers.map((power) => rekeyPower(power, createId, references));
}

export function remapImportedAssets(
  assets: CharacterAsset[] | undefined,
  powerIdMap: ReadonlyMap<string, string>,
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
