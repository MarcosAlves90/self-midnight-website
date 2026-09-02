import { describe, expect, it } from "vitest";
import { parseCharacterPack } from "./parse";
import { createCharacterPackTemplate } from "./template";
import { advantageCatalog } from "@/modules/advantages";

describe("character pack template", () => {
  it("generates an AI-editable example with the stable envelope", () => {
    const template = createCharacterPackTemplate();

    expect(template.format).toBe("midnight.character-pack");
    expect(template.version).toBe(2);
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

  it("teaches an offline AI how to fill every supported part of the pack", () => {
    const guide = createCharacterPackTemplate().meta?.aiGuide;

    expect(guide?.workflow.length).toBeGreaterThanOrEqual(5);
    expect(guide?.rules.join(" ")).toContain("ID");
    expect(guide?.fieldReference.identity.fields?.heroName?.description).toContain(
      "codinome",
    );
    expect(guide?.fieldReference.powers.example).toContain("effects");
    expect(guide?.fieldReference.advantages?.description).toContain("vantagens");
    expect(guide?.examples.minimal).toContain("characters");
    expect(guide?.examples.foldered).toContain("folderKey");
    expect(guide?.examples.complete).toContain("advantages");
  });

  it("ships valid examples for the main authoring scenarios", () => {
    const examples = createCharacterPackTemplate().meta?.aiGuide?.examples ?? {};

    for (const source of Object.values(examples)) {
      expect(parseCharacterPack(source)).toMatchObject({ ok: true });
    }
  });

  it("embeds the complete deterministic advantage catalog for offline agents", () => {
    const guide = createCharacterPackTemplate().meta?.aiGuide;
    expect(Object.keys(guide?.advantageCatalog ?? {}).sort()).toEqual(Object.keys(advantageCatalog).sort());
    expect(guide?.advantageCatalog.ataque_poderoso).toMatchObject({ category: "combate", ranked: true, maxRanks: 4, costPerRank: 1 });
    expect(guide?.advantageCatalog.ataque_aprimorado).toMatchObject({ category: "combate", ranked: false, costPerRank: 1 });
  });
});
