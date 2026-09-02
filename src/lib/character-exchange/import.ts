import type { IdentityData } from "@/lib/types/character";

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
