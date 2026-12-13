import { describe, expect, it } from "vitest";
import {
  quoteEquipmentCapability,
  resolveEquipmentCapability,
} from "./operational-equipment-capability";
import {
  SESSION_EQUIPMENT_IDS,
  SESSION_EQUIPMENT_PRESETS,
} from "./session-equipment-presets";
import type { CharacterAsset } from "./types";

describe("operational equipment capability", () => {
  it.each(SESSION_EQUIPMENT_IDS)(
    "keeps %s certified at the exact old price",
    (id) => {
      const { label, profile, pointCost } = SESSION_EQUIPMENT_PRESETS[id];
      const asset: CharacterAsset = {
        id,
        name: label,
        kind: "equipment",
        profile,
        pointCost,
      };
      expect(resolveEquipmentCapability(asset)).toMatchObject({
        status: "certified",
        points: pointCost,
      });
      expect(
        resolveEquipmentCapability({ ...asset, pointCost: pointCost + 1 }),
      ).toEqual({
        status: "assisted",
        reason: "noncanonical-cost",
      });
    },
  );

  it("preserves a legacy armor record with an explicit zero for its unused shield field", () => {
    const { profile, pointCost, label } = SESSION_EQUIPMENT_PRESETS.leather;
    if (profile.kind !== "armor") throw Error("fixture must be armor");
    expect(
      resolveEquipmentCapability({
        id: "legacy",
        name: label,
        kind: "equipment",
        pointCost,
        profile: { ...profile, activeDefenseBonus: 0, impervious: false },
      }),
    ).toMatchObject({ status: "certified", kind: "protection", rank: 1 });
  });

  it("does not treat ranged Strength, linked effects, or conditional armor as unconditional", () => {
    const base = {
      id: "synthetic",
      name: "Treino",
      kind: "equipment" as const,
      pointCost: 4,
    };
    expect(
      quoteEquipmentCapability({
        ...base,
        profile: {
          kind: "weapon",
          category: "ranged",
          effect: { effectId: "dano", strengthBased: true, rank: 2 },
          criticalRange: 20,
        },
      }),
    ).toMatchObject({ status: "assisted" });
    expect(
      quoteEquipmentCapability({
        ...base,
        profile: {
          kind: "weapon",
          category: "melee",
          effect: { effectId: "aflicao", rank: 2 },
          criticalRange: 20,
        },
      }),
    ).toMatchObject({ status: "assisted" });
    expect(
      quoteEquipmentCapability({
        ...base,
        profile: {
          kind: "armor",
          category: "modern",
          protectionRank: 4,
          limitedTo: "condicional",
        },
      }),
    ).toMatchObject({ status: "assisted" });
    expect(
      resolveEquipmentCapability({
        ...base,
        kind: "device",
        linkedPowerIds: ["linked"],
      }),
    ).toEqual({ status: "assisted", reason: "device-link" });
  });

  it("only recognizes the typed and paid tool, not its name or descriptors", () => {
    const base = {
      id: "tool",
      name: "Multiferramenta",
      kind: "equipment" as const,
      pointCost: 1,
    };
    expect(resolveEquipmentCapability(base)).toEqual({
      status: "assisted",
      reason: "no-profile",
    });
    const equipped = {
      ...base,
      profile: { kind: "tool" as const, feature: "multi-tool" as const },
    };
    expect(resolveEquipmentCapability(equipped)).toEqual({
      status: "certified",
      kind: "repair-assistance",
      missingToolsPenalty: -2,
      points: 1,
    });
    expect(
      resolveEquipmentCapability({ ...equipped, pointCost: 0 }),
    ).toMatchObject({ status: "assisted" });
  });
});
