import { describe, expect, it } from "vitest";
import { mapFirestoreToCharacter } from "./character-mapper";

const baseData = {
  userId: "user-1",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-02T00:00:00.000Z"),
  identity: {
    name: "Marcos",
    heroName: "Self Midnight",
  },
};

describe("mapFirestoreToCharacter advantages", () => {
  it("hydrates legacy documents without advantages as an empty list", () => {
    const character = mapFirestoreToCharacter("character-1", baseData);

    expect(character.advantages).toEqual([]);
  });

  it("preserves persisted advantage instances without catalog coupling", () => {
    const character = mapFirestoreToCharacter("character-1", {
      ...baseData,
      advantages: [
        {
          id: "advantage-instance-1",
          advantageId: "unknown-catalog-id",
          ranks: 2,
          notes: "Escolha feita fora do catalogo atual.",
        },
      ],
    });

    expect(character.advantages).toEqual([
      {
        id: "advantage-instance-1",
        advantageId: "unknown-catalog-id",
        ranks: 2,
        notes: "Escolha feita fora do catalogo atual.",
      },
    ]);
  });

  it("hydrates a persisted construct profile and leaves legacy profiles absent", () => {
    const construct = mapFirestoreToCharacter("construct-1", {
      ...baseData,
      constructProfile: {
        kind: "construct",
        absentAbilities: "strength-agility",
        noStamina: true,
        fortitudeImmunity: true,
      },
    });

    expect(construct.constructProfile).toEqual({
      kind: "construct",
      absentAbilities: "strength-agility",
      noStamina: true,
      fortitudeImmunity: true,
    });
    expect(
      mapFirestoreToCharacter("legacy-1", baseData).constructProfile,
    ).toBeUndefined();
  });

  it("defaults legacy award totals to zero and preserves recorded totals", () => {
    expect(
      mapFirestoreToCharacter("legacy-2", baseData).awardedPowerPoints,
    ).toBe(0);
    expect(
      mapFirestoreToCharacter("awarded-1", {
        ...baseData,
        awardedPowerPoints: 7,
      }).awardedPowerPoints,
    ).toBe(7);
  });
});
