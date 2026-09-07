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
    expect(parseCharacterPack(JSON.stringify(first))).toMatchObject({
      ok: true,
    });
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
    expect(
      guide?.fieldReference.identity.fields?.heroName?.description,
    ).toContain("codinome");
    expect(guide?.fieldReference.powers.example).toContain("effects");
    expect(guide?.fieldReference.advantages?.description).toContain(
      "vantagens",
    );
    expect(
      guide?.fieldReference.characters?.fields?.assets?.fields?.profile
        ?.description,
    ).toContain("equipment");
    expect(
      guide?.fieldReference.characters?.fields?.assets?.fields?.profile?.fields
        ?.effect?.description,
    ).toContain("arma");
    expect(
      guide?.fieldReference.characters?.fields?.assets?.fields?.profile?.fields
        ?.speed?.description,
    ).toContain("movimento");
    expect(guide?.rules.join(" ")).toContain("quartel-general");
    expect(guide?.workflow.join(" ")).toContain("15 pontos de poder");
    expect(guide?.workflow.join(" ")).toContain("constructProfile");
    expect(guide?.rules.join(" ")).toContain("immobile-intellect");
    expect(
      guide?.fieldReference.characters?.fields?.constructProfile?.description,
    ).toContain("Construct");
    expect(guide?.advantageCatalog.sidekick).toMatchObject({
      name: "Sidekick",
      ranked: true,
    });
    expect(
      guide?.fieldReference.characters?.fields?.assets?.fields?.profile?.fields
        ?.features?.description,
    ).toContain("headquarters");
    expect(guide?.examples.minimal).toContain("characters");
    expect(guide?.examples.foldered).toContain("folderKey");
    expect(guide?.examples.construct).toContain("absentAbilities");
    expect(guide?.examples.complete).toContain("advantages");
  });

  it("ships valid examples for the main authoring scenarios", () => {
    const examples =
      createCharacterPackTemplate().meta?.aiGuide?.examples ?? {};

    for (const source of Object.values(examples)) {
      expect(parseCharacterPack(source)).toMatchObject({ ok: true });
    }
  });

  it("embeds the complete deterministic advantage catalog for offline agents", () => {
    const guide = createCharacterPackTemplate().meta?.aiGuide;
    expect(Object.keys(guide?.advantageCatalog ?? {}).sort()).toEqual(
      Object.keys(advantageCatalog).sort(),
    );
    for (const [id, definition] of Object.entries(advantageCatalog)) {
      const entry = guide?.advantageCatalog[id];
      expect(entry).toMatchObject({
        id,
        name: definition?.name,
        category: definition?.category,
        ranked: definition?.ranked,
        costPerRank: 1,
        summary: definition?.summary,
      });
      if (definition?.maxRanks !== undefined)
        expect(entry?.maxRanks).toBe(definition.maxRanks);
    }
  });
});
