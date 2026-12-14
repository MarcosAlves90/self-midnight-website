import { expect, it } from "vitest";
import { LocalCharacterRepository } from "@/services/repository/local-character-repo";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { exportCharacterPack } from "./export";
import { parseCharacterPack } from "./parse";
import { createCharacterPackTemplate } from "./template";
import {
  isExtensionEnvelope,
  mergeOpaqueExtensions,
  serializeOpaqueExtensions,
} from "./opaque-extensions";

it("restores opaque namespaced entries after importing and re-exporting a sheet", async () => {
  const extensions = {
    "tools.example": {
      version: 2,
      author: "Tool",
      payload: { arrays: [[1, 2], [3]], ignoredRankBonus: 99 },
    },
    "midnight.future": { enabled: true },
  };
  expect(isExtensionEnvelope(extensions["tools.example"])).toBe(true);
  expect(isExtensionEnvelope(extensions["midnight.future"])).toBe(false);
  const pack = createCharacterPackTemplate();
  pack.extensions = extensions;
  pack.characters[0].packExtensionsJson = "cannot override the pack";
  const parsed = parseCharacterPack(JSON.stringify(pack));
  if (!parsed.ok) throw new Error("Unexpected validation failure.");
  const repo = new LocalCharacterRepository("opaque-roundtrip");
  const imported = await repo.importCharacterPack(parsed.plan);
  const character = await repo.getCharacter(imported.characterIds[0]);
  if (!character) throw new Error("Import failed.");
  const exported = exportCharacterPack({
    characters: [character],
    folders: [],
  });
  expect(exported.extensions).toEqual(extensions);
  expect(exported.characters[0]).not.toHaveProperty("packExtensionsJson");
  expect(exported.characters[0].status).toEqual(
    parsed.plan.characters[0].data.status,
  );
  const hydrated = mapFirestoreToCharacter(character.id, { ...character });
  expect(hydrated.packExtensionsJson).toBe(
    serializeOpaqueExtensions(extensions),
  );
});

it("deduplicates equivalent values and refuses conflicting namespaces", () => {
  const one = serializeOpaqueExtensions({ "tool.example": { a: 1, b: 2 } });
  const same = serializeOpaqueExtensions({ "tool.example": { b: 2, a: 1 } });
  const different = serializeOpaqueExtensions({ "tool.example": { a: 2 } });
  expect(mergeOpaqueExtensions([one, same])).toEqual({
    "tool.example": { a: 1, b: 2 },
  });
  expect(() => mergeOpaqueExtensions([one, different])).toThrow(/conflitantes/);
});

it("rejects a malformed extension map without treating JSON as a trait", () => {
  const result = parseCharacterPack(
    JSON.stringify({
      ...createCharacterPackTemplate(),
      extensions: { traits: { strength: 50 } },
    }),
  );
  expect(result).toMatchObject({ ok: false, errors: [{ path: "extensions" }] });
});

it("reserves appearance when translating a generic character pack, not unrelated fields", () => {
  const pack = createCharacterPackTemplate();
  pack.characters[0].cardAppearance = "not an appearance import";
  Object.assign(pack.characters[0].identity, { cardAppearance: "invalid nested location", futureIdentityField: "keep" });
  pack.characters[0].futureLabel = "keep";
  const result = parseCharacterPack(JSON.stringify(pack));
  if (!result.ok) throw new Error("Unexpected validation failure.");
  const fields = result.plan.characters[0].data;
  expect(fields).toMatchObject({ futureLabel: "keep" });
  expect(fields).not.toHaveProperty("cardAppearance");
  expect(fields.identity).not.toHaveProperty("cardAppearance");
  expect(fields.identity).toMatchObject({ futureIdentityField: "keep" });
});
