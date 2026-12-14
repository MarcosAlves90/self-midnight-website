import { describe, expect, it } from "vitest";
import { quoteHeadquartersConstruction, previewLegacyHeadquarters } from "./headquarters-construction";
import { deriveCanonicalAssetPrice } from "./canonical-asset-pricing";
import type { EquipmentHeadquartersProfile } from "./types";

const team: EquipmentHeadquartersProfile = {
  kind: "headquarters", size: "medium", toughness: 10,
  construction: { version: 1, facilities: [
    { id: "communications" }, { id: "computer" }, { id: "library" }, { id: "living-space" },
  ] },
};

describe("structured fictional headquarters", () => {
  it("prices Medium, Toughness 10 and four facilities at 7 EP", () => {
    expect(quoteHeadquartersConstruction(team)).toMatchObject({
      status: "priced", points: 7, sizePoints: 1, toughnessPoints: 2,
      facilities: [{ operation: "communications" }, { operation: "gm" }, { operation: "gm" }, { operation: "gm" }],
    });
    expect(deriveCanonicalAssetPrice({
      id: "team", name: "Equipe fictícia", kind: "equipment", pointCost: 7, profile: team,
    }, { assets: [], powers: [] })).toMatchObject({ points: 7, source: "headquarters-construction" });
  });
  it("keeps the exterior distinct from the purchased size and caps game DC at 40", () => {
    const construction = { version: 1 as const, facilities: [
      { id: "security-system" as const, ranks: 5 },
      { id: "dual-size" as const, exterior: "tiny" as const },
    ] };
    expect(quoteHeadquartersConstruction({ ...team, construction })).toMatchObject({
      status: "priced", sizePoints: 1, points: 9,
      facilities: [{ reference: "CD 40 (apenas regra de jogo)" }, { reference: "tiny" }],
    });
    expect(quoteHeadquartersConstruction({ ...team, size: "tiny", construction })).toMatchObject({ reason: "facility" });
    expect(quoteHeadquartersConstruction({ ...team, construction: {
      ...construction, facilities: [{ id: "security-system", ranks: 6 }],
    } })).toMatchObject({ reason: "facility" });
  });
  it("uses negative size only against the same structure and never prices duplicate or free-text capabilities", () => {
    expect(quoteHeadquartersConstruction({ ...team, size: "fine", toughness: 6, features: ["Comunicações"],
      construction: { version: 1, facilities: [] },
    })).toMatchObject({ status: "priced", points: 0, facilities: [] });
    expect(quoteHeadquartersConstruction({ ...team, construction: { version: 1,
      facilities: [{ id: "library" }, { id: "library", bonus: 8 }],
    } })).toMatchObject({ status: "unsupported" });
    expect(quoteHeadquartersConstruction({ ...team, toughness: 9 })).toMatchObject({ reason: "traits" });
  });
  it("previews known legacy features without writes and does not assume unpriced features", () => {
    const legacy: EquipmentHeadquartersProfile = {
      kind: "headquarters", size: "medium", toughness: 10, features: ["Communications", "Biblioteca"],
    };
    const original = structuredClone(legacy);
    expect(previewLegacyHeadquarters(legacy)).toMatchObject({ quote: { status: "priced", points: 5 },
      profile: { construction: { facilities: [{ id: "communications" }, { id: "library" }] } } });
    expect(legacy).toEqual(original);
    expect(previewLegacyHeadquarters({ ...legacy, features: ["Custom room"] })).toEqual({
      quote: { status: "unsupported", reason: "unsupported-legacy" },
    });
  });
});

describe("alternate personal headquarters", () => {
  it("retains each full quote but charges the largest and one EP per other headquarters", async () => {
    const { planAlternateEquipmentChange, quoteAlternateEquipmentGroup } = await import("./alternate-equipment");
    const { calculateEquipmentPointBreakdown } = await import("./asset-budget");
    const full = { id: "large-hq", name: "Sede de equipe", kind: "equipment" as const,
      profile: team, pointCost: 7 };
    const small = { id: "small-hq", name: "Sede secundária", kind: "equipment" as const,
      pointCost: 2, profile: { kind: "headquarters" as const, size: "small" as const, toughness: 8,
        construction: { version: 1 as const, facilities: [{ id: "library" as const }] } } };
    const selection = { kind: "headquarters" as const, groupId: "hq-group", label: "Sedes",
      memberIds: [small.id, full.id] };
    const result = planAlternateEquipmentChange([full, small], selection);
    expect(result).toMatchObject({ status: "ready", previousPoints: 9, nextPoints: 8 });
    if (result.status !== "ready") return;
    expect(result.assets.map(({ pointCost }) => pointCost)).toEqual([7, 2]);
    expect(calculateEquipmentPointBreakdown([{ id: "ep", advantageId: "equipamento", ranks: 2 }], result.assets).spent).toBe(8);
    expect(quoteAlternateEquipmentGroup([full, small], { ...selection, kind: undefined })).toMatchObject({ status: "rejected" });
    const shared = { ...full, campaignVehicleCostShare: {
      campaignId: "campaign", vehicleAssetId: full.id, groupAssetIds: [full.id],
      canonicalEquipmentCost: 7, contributionPoints: 3,
    } };
    expect(quoteAlternateEquipmentGroup([shared, small], selection)).toMatchObject({ reason: "incompatible-financing" });
  });
});
