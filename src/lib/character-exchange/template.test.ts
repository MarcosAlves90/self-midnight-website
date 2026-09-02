import { describe, expect, it } from "vitest";
import { parseCharacterPack } from "./parse";
import { createCharacterPackTemplate } from "./template";

describe("character pack template", () => {
  it("generates an AI-editable example with the stable envelope", () => {
    const template = createCharacterPackTemplate();

    expect(template.format).toBe("midnight.character-pack");
    expect(template.version).toBe(1);
    expect(template.characters).toHaveLength(1);
    expect(template.meta?.template).toBe(true);
  });

  it("is valid, deterministic, and contains no internal identifiers", () => {
    const first = createCharacterPackTemplate();

    expect(createCharacterPackTemplate()).toEqual(first);
    expect(parseCharacterPack(JSON.stringify(first))).toMatchObject({ ok: true });
    expect(first.meta?.description).toContain("Português");
    expect(first.characters[0].identity.name).not.toBe("");
    expect(first.characters[0].identity.heroName).not.toBe("");
    expect(first.characters[0].identity.profileImage).toMatch(/^https:\/\//);
    expect(first.characters[0].identity.imagePosition).toBe(50);
    expect(first.characters[0]).not.toHaveProperty("id");
    expect(first.characters[0].identity).not.toHaveProperty("id");
  });
});
