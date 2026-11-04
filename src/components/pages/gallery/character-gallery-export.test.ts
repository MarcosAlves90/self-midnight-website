import { describe, expect, it } from "vitest";
import type { CharacterDocument, Folder } from "@/lib/types/character";
import { exportCharacterPack } from "@/lib/character-exchange";
import { getVisibleGalleryExportSelection } from "./character-gallery";

const identity = {
  name: "Nome civil",
  heroName: "Codinome",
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

function character(
  id: string,
  options: { adminHidden?: boolean; folderId?: string } = {},
): CharacterDocument {
  return {
    id,
    userId: "account-2",
    createdAt: new Date("2026-09-02T00:00:00.000Z"),
    updatedAt: new Date("2026-09-02T00:00:00.000Z"),
    version: 1,
    adminHidden: options.adminHidden,
    folderId: options.folderId,
    identity: { ...identity, name: id, heroName: id },
    attributes: [],
    skills: [],
    powers: [],
    advantages: [],
    status: { powerLevel: 1, extraPoints: 0 },
    customDescriptors: [],
  };
}

const folders: Folder[] = [
  {
    id: "visible-folder",
    name: "Visível",
    createdAt: new Date("2026-09-02T00:00:00.000Z"),
    updatedAt: new Date("2026-09-02T00:00:00.000Z"),
  },
  {
    id: "hidden-folder",
    name: "Oculta",
    createdAt: new Date("2026-09-02T00:00:00.000Z"),
    updatedAt: new Date("2026-09-02T00:00:00.000Z"),
  },
];

describe("gallery batch export visibility", () => {
  it("does not export hidden admin records or hidden folders from another account", () => {
    const selection = getVisibleGalleryExportSelection(
      [
        character("visible-character", { folderId: "visible-folder" }),
        character("hidden-character", { adminHidden: true }),
        character("hidden-folder-character", { folderId: "hidden-folder" }),
      ],
      folders,
      true,
      (folderId) => folderId === "hidden-folder",
    );

    const pack = exportCharacterPack({
      ...selection,
      includeAllFolders: true,
    });

    expect(pack.characters.map(({ identity: item }) => item.name)).toEqual([
      "visible-character",
    ]);
    expect(pack.folders.map((folder) => folder.name)).toEqual(["Visível"]);
  });
});
