import { projectEquipmentCatalogSources } from "./equipment-catalog-lineage";
import { describe, expect, it } from "vitest";
import baseline from "../../../../docs/inventory/chapter-7-capability-baseline.json";
import { getSessionEquipmentPreset } from "./session-equipment-presets";
import { resolveEquipmentCapability } from "./operational-equipment-capability";
import {
  createAssetFromCatalog, EQUIPMENT_CATALOG_CATEGORIES, equipmentCatalogSourceAllowed,
  findEquipmentCatalogEntries, parseEquipmentCatalogSource, readEquipmentCatalogEntry,
} from "./equipment-catalog";

describe("versioned Midnight equipment catalog", () => {
  it("has unique stable IDs, bilingual names and a finite printed-page and cost decision per released entry", () => {
    const rows = findEquipmentCatalogEntries();
    expect(new Set(rows.map(({ id }) => id)).size).toBe(rows.length);
    expect([...new Set(rows.map(({ category }) => category))].sort()).toEqual(Object.keys(EQUIPMENT_CATALOG_CATEGORIES).sort());
    for (const row of rows) {
      expect(row.version).toBe(1);
      expect(row.englishName && row.name && row.summary).toBeTruthy();
      expect(row.pages.every((page) => page >= 213 && page <= 231)).toBe(true);
      if (row.sourceRow) {
        const source = baseline.exampleDiagnostics[row.sourceRow.section];
        expect(row.pages).toEqual([source.printedPage]);
        const item = source.rows.find(({ ordinal }) => ordinal === row.sourceRow?.ordinal);
        expect(item?.publishedEP).toBe(row.referencePoints);
      }
      if (row.support === "automatic") {
        expect(row.auditedPoints).toBe(row.referencePoints);
        expect(row.costDecision).toBe("matched");
        expect(resolveEquipmentCapability(createAssetFromCatalog(row.id, "distinct")!).status).toBe("certified");
      }
      if (row.support === "assisted" && row.availability === "standard") {
        expect(row.costDecision).toBe("declared-only");
        expect(resolveEquipmentCapability(createAssetFromCatalog(row.id, "distinct")!).status).toBe("assisted");
      }
    }
    expect(baseline.exampleDiagnostics.closeGear.rows.length + baseline.exampleDiagnostics.rangedGear.rows.length +
      baseline.exampleDiagnostics.areaGear.rows.length + baseline.exampleDiagnostics.protectionGear.rows.length).toBe(49);
  });

  it("pins every current quote, offer and availability without substituting reference points", () => {
    const evidence = baseline.catalogRegression635.entries;
    expect(findEquipmentCatalogEntries().map((row) => ({
      id: row.id, price: row.auditedPoints, reference: row.referencePoints,
      offer: row.availability === "builder" ? "builder" : createAssetFromCatalog(row.id, "fixture") ? "model" : "reference",
      support: row.support, availability: row.availability, pages: row.pages,
    }))).toEqual(evidence);
    for (const row of evidence) {
      const copy = createAssetFromCatalog(row.id, "fixture");
      if (row.offer !== "model") expect(copy).toBeUndefined();
      else expect(copy?.pointCost).toBe(row.price ?? row.reference);
    }
  });

  it("uses accent-insensitive localized and English searches without dropping combined category and support filters", () => {
    expect(findEquipmentCatalogEntries({ query: "sinalizador equipe" }).map(({ id }) => id)).toEqual(["midnight-field-beacon"]);
    expect(findEquipmentCatalogEntries({ query: "eletrônicos chave", category: "electronics", support: "automatic" })[0]?.id)
      .toBe("midnight-field-multitool");
    expect(findEquipmentCatalogEntries({ query: "súrvey optic", support: "assisted" })[0]?.id).toBe("midnight-watch-optic");
    expect(findEquipmentCatalogEntries({ query: "súrvey optic", support: "automatic" })).toHaveLength(0);
    expect(findEquipmentCatalogEntries({ query: "不存在" })).toEqual([]);
  });

  it("preserves all legacy actions/prices and clones data per new item without mutating the source", () => {
    for (const [preset, points] of [["light-pistol", 6], ["leather", 1], ["chain-mail", 3]] as const) {
      const copy = createAssetFromCatalog("legacy-" + preset, "copy-" + preset)!;
      expect(getSessionEquipmentPreset(copy)).toBe(preset);
      expect(copy.pointCost).toBe(points);
    }
    const a = createAssetFromCatalog("midnight-training-shield", "copy-a")!;
    const b = createAssetFromCatalog("midnight-training-shield", "copy-b")!;
    if (a.profile?.kind === "armor") a.profile.activeDefenseBonus = 4;
    a.name = "Custom";
    expect(b.profile).toMatchObject({ activeDefenseBonus: 1 });
    expect(readEquipmentCatalogEntry("midnight-training-shield")?.name).toBe("Escudo de academia");
    expect(a.id).not.toBe(b.id);
    expect(a.catalogSource).toEqual(b.catalogSource);
    expect(resolveEquipmentCapability(a).status).toBe("assisted");
  });

  it("uses a trusted character receipt, not optional presentation data in the asset", () => {
    const template = createAssetFromCatalog("midnight-training-shield", "copied")!;
    const [raw] = projectEquipmentCatalogSources([template], undefined);
    expect(raw).not.toHaveProperty("catalogSource");
    const source = { id: "midnight-training-shield", version: 1 };
    const [hydrated] = projectEquipmentCatalogSources([{ ...raw, name: "Later customization" }],
      [{ assetId: raw.id, source }]);
    expect(hydrated).toMatchObject({ name: "Later customization", catalogSource: source });
    expect(projectEquipmentCatalogSources([], [{ assetId: raw.id, source }])).toEqual([]);
  });

  it("will not acquire restricted or reference-only source records or assign false and future lineage", () => {
    const held = { id: "midnight-scene-area-reference", version: 1 };
    expect(createAssetFromCatalog(held.id, "reference")).toBeUndefined();
    expect(createAssetFromCatalog("midnight-headquarters-builder", "reference")).toBeUndefined();
    expect(createAssetFromCatalog("missing", "reference")).toBeUndefined();
    expect(equipmentCatalogSourceAllowed(held)).toBe(false);
    expect(equipmentCatalogSourceAllowed({ id: "midnight-training-shield", version: 2 })).toBe(false);
    expect(parseEquipmentCatalogSource({ ...held, unexpected: true })).toBeUndefined();
    const retired = { id: "legacy-retired-sample", version: 1 };
    expect(equipmentCatalogSourceAllowed(retired, retired)).toBe(true);
  });
});
