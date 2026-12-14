import { performance } from "node:perf_hooks";
import { expect, it } from "vitest";
import { planAlternateEquipmentChange, quoteAlternateEquipmentGroup } from "@/modules/character-assets/domain/alternate-equipment";
import { calculateEquipmentPointBreakdown } from "@/modules/character-assets/domain/asset-budget";
import { diagnoseInventoryPrices } from "@/modules/character-assets/domain/canonical-asset-pricing";
import type { CharacterAsset } from "@/modules/character-assets/domain/types";

const blocks = [1, 5, 10] as const;
function fixture(blockCount: number) {
  let assets: CharacterAsset[] = [];
  const groups = Array.from({ length: blockCount }, (_, block) => {
    const groupId = `kit-${block}`;
    const items: CharacterAsset[] = [4, 2, 1, 2, 2, 2, 2, 2].map((rank, index) => ({
      id: `${groupId}-${index}`, name: `Fictional protection ${block}/${index}`, kind: "equipment",
      pointCost: rank, profile: { kind: "armor", category: "archaic", protectionRank: rank },
    }));
    assets.push(...items, { id: `${groupId}-narrative`, name: "Fictional narrative", kind: "equipment", pointCost: 0 },
      { id: `${groupId}-legacy`, name: "Fictional recorded price", kind: "equipment", pointCost: 3 });
    return { groupId, label: `Fictional kit ${block}`, memberIds: items.slice(0, 3).map((i) => i.id) };
  });
  for (const group of groups) {
    const plan = planAlternateEquipmentChange(assets, group);
    if (plan.status !== "ready") throw Error("Invalid benchmark fixture");
    assets = [...plan.assets];
  }
  return { groups, assets, powers: [] };
}

function measure(fn: () => unknown) {
  for (let i = 0; i < 300; i++) fn();
  const ms = Array.from({ length: 100 }, () => {
    const start = performance.now();
    for (let i = 0; i < 50; i++) fn();
    return (performance.now() - start) / 50;
  }).sort((a, b) => a - b);
  return { p50Ms: +ms[49].toFixed(4), p95Ms: +ms[94].toFixed(4) };
}

it.skipIf(process.env.MIDNIGHT_CHAPTER_7_PRICING_BASELINE !== "1")(
  "Chapter 7: local quote, dry-run and balance baseline at 10, 50 and 100 assets",
  () => {
    for (const count of blocks) {
      const sheet = fixture(count);
      const before = JSON.stringify(sheet);
      const quoteAll = () => sheet.groups.map((g) => quoteAlternateEquipmentGroup(sheet.assets, g));
      const dryRun = () => diagnoseInventoryPrices(sheet);
      const balance = () => calculateEquipmentPointBreakdown(
        [{ id: "fictional-allowance", advantageId: "equipamento", ranks: count * 4 }], sheet.assets,
      );
      expect(quoteAll()).toEqual(sheet.groups.map((g) => expect.objectContaining({
        groupId: g.groupId, status: "quoted", total: 6, baseAssetId: g.memberIds[0],
      })));
      const diagnoses = dryRun().map((result) => result.diagnosis.status);
      expect(diagnoses.filter((s) => s === "narrative")).toHaveLength(count);
      expect(diagnoses.filter((s) => s === "manual-legacy")).toHaveLength(count);
      expect(diagnoses.filter((s) => s === "consistent")).toHaveLength(count * 8);
      expect(balance()).toMatchObject({ allowance: count * 20, spent: count * 19, remaining: count });
      expect(quoteAlternateEquipmentGroup(sheet.assets, { ...sheet.groups[0], memberIds: ["missing", sheet.groups[0].memberIds[0]] }))
        .toEqual({ status: "rejected", reason: "missing-member" });
      console.log({ assets: sheet.assets.length, groups: count, quoteAll: measure(quoteAll), dryRun: measure(dryRun),
        balance: measure(balance), syntheticJsonBytes: Buffer.byteLength(before) });
      expect(JSON.stringify(sheet)).toBe(before);
    }
  },
);
