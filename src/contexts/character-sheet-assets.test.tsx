import { describe, expect, it, vi } from "vitest";
import type { CharacterAsset } from "@/modules/character-assets";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyListSectionUpdate,
  buildCharacterFingerprint,
  type CharacterSheetState,
} from "./CharacterSheetContext";

const asset: CharacterAsset = {
  id: "asset-1",
  name: "Kit médico",
  kind: "equipment",
  pointCost: 3,
};

describe("CharacterSheetProvider assets", () => {
  it("includes assets in the character fingerprint", () => {
    const base = characterDocument([]);
    const withAsset = characterDocument([asset]);

    expect(buildCharacterFingerprint(base)).not.toBe(
      buildCharacterFingerprint(withAsset),
    );
  });

  it("autosaves changed assets as one section", () => {
    const previous = sheetState([]);
    const nextAssets = [asset];
    const scheduleAutoSave = vi.fn();
    const dirtyFields = new Set<string>();
    const stateRef = { current: previous };

    applyListSectionUpdate(
      previous.assets,
      nextAssets,
      "assets",
      scheduleAutoSave,
      (updater) => {
        const next =
          typeof updater === "function" ? updater(dirtyFields) : updater;
        next.forEach((field) => dirtyFields.add(field));
      },
      vi.fn(),
      stateRef,
      (assets) => ({ ...previous, assets }),
    );

    expect(dirtyFields).toEqual(new Set(["assets"]));
    expect(scheduleAutoSave).toHaveBeenCalledWith({ assets: nextAssets });
    expect(stateRef.current.assets).toEqual(nextAssets);
  });
});

function sheetState(assets: CharacterAsset[]): CharacterSheetState {
  return {
    identity: emptyIdentity(),
    attributes: [],
    skills: [],
    powers: [],
    advantages: [],
    assets,
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    },
    customDescriptors: [],
  };
}

function characterDocument(assets: CharacterAsset[]): CharacterDocument {
  return {
    id: "character-1",
    userId: "user-1",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    version: 1,
    identity: emptyIdentity(),
    attributes: [],
    skills: [],
    powers: [],
    advantages: [],
    assets,
    status: { powerLevel: 10, extraPoints: 0 },
    customDescriptors: [],
  };
}

function emptyIdentity() {
  return {
    name: "",
    heroName: "",
    alternateIdentity: "",
    gender: "",
    age: "",
    height: "",
    weight: "",
    eyes: "",
    hair: "",
    groupAffiliation: "",
    baseOfOperations: "",
    powerOrigin: "",
    motivation: "",
    placeOfBirth: "",
    occupation: "",
    favoriteColor: "",
    history: "",
    complications: [],
  };
}
