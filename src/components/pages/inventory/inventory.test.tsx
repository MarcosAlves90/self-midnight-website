import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CharacterAsset } from "@/modules/character-assets";

const sheetContextRef = vi.hoisted(() => ({
  current: {
    state: {
      assets: [
        {
          id: "device-1",
          name: "Exotraje",
          kind: "device",
          pointCost: 4,
          linkedPowerIds: ["power-1"],
        } satisfies CharacterAsset,
        {
          id: "vehicle-1",
          name: "Carro de fuga",
          kind: "equipment",
          pointCost: 10,
          profile: {
            kind: "vehicle",
            size: "large",
            strength: 4,
            speed: [{ mode: "ground", effectId: "speed", rank: 6 }],
            defense: -1,
            toughness: 7,
            features: ["alarme"],
          },
        } satisfies CharacterAsset,
        {
          id: "headquarters-1",
          name: "Base da equipe",
          kind: "equipment",
          pointCost: 5,
          profile: {
            kind: "headquarters",
            size: "medium",
            toughness: 8,
            features: ["laboratório"],
          },
        } satisfies CharacterAsset,
      ],
      powers: [{ id: "power-1", name: "Rajada ígnea" }],
    },
    buildReport: {
      equipmentBudget: {
        equipmentAdvantageRanks: 2,
        allowance: 10,
        spent: 0,
        remaining: 10,
      },
    },
    isReady: true,
    isSyncing: false,
    updateAssets: vi.fn(),
  },
}));

vi.mock("@/contexts/CharacterSheetContext", () => ({
  useCharacterSheet: () => sheetContextRef.current,
}));

import Inventory from "./inventory";

describe("Inventory", () => {
  it("renders the asset list, linked power and equipment ledger", () => {
    const markup = renderToStaticMarkup(<Inventory />);
    const source = readFileSync(
      new URL("./inventory.tsx", import.meta.url),
      "utf8",
    );

    expect(markup).toContain("Bens registrados");
    expect(markup).toContain("Exotraje");
    expect(markup).toContain("Poderes: Rajada ígnea");
    expect(markup).toContain("Orçamento de Equipment");
    expect(markup).toContain('id="asset-name"');
    expect(markup).toContain("Veículo");
    expect(markup).toContain("ground");
    expect(markup).toContain("Base da equipe");
    expect(markup).toContain("Quartel-general");
    expect(source).toContain("headquartersProfile");
    expect(source).toContain('id="headquarters-size"');
  });
});
