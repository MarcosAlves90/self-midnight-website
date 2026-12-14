import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CharacterAsset } from "@/modules/character-assets";
import { validateAssetDraft } from "./inventory-form";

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
          id: "vehicle-alternate-1",
          name: "Motocicleta",
          kind: "equipment",
          pointCost: 1,
          alternateVehicle: {
            baseVehicleAssetId: "vehicle-1",
            fullPointCost: 10,
          },
          profile: {
            kind: "vehicle",
            size: "medium",
            strength: 1,
            speed: [{ mode: "ground", effectId: "speed-moto", rank: 6 }],
            defense: 2,
            toughness: 5,
          },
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

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "test-owner" } }),
}));

vi.mock("@/contexts/CharacterContext", () => ({
  useCharacter: () => ({
    selectedCharacter: {
      id: "sheet",
      userId: "test-owner",
      version: 1,
      ...sheetContextRef.current.state,
    },
    setSelectedCharacter: vi.fn(),
  }),
}));

import Inventory from "./inventory";

describe("Inventory", () => {
  it("renders compact grouped rows, details and equipment points without opening the form", () => {
    const markup = renderToStaticMarkup(<Inventory />);
    const source = readFileSync(
      new URL("./inventory.tsx", import.meta.url),
      "utf8",
    );

    expect(markup).toContain("Equipamentos");
    expect(markup).toContain("Dispositivos ligados a poderes");
    expect(markup).toContain("Tabela");
    expect(markup).toContain("Cards");
    expect(markup).toContain("Exotraje");
    expect(markup).toContain("Poderes: Rajada ígnea");
    expect(markup).toContain("0 de 10 pontos de equipamento usados");
    expect(markup).not.toContain('id="asset-name"');
    expect(markup).toContain("Veículo");
    expect(markup).toContain("ground");
    expect(markup).toContain("Base da equipe");
    expect(markup).toContain("Quartel-general");
    expect(markup).toContain("Motocicleta");
    expect(markup).toContain("Veículo alternativo de Carro de fuga");
    expect(markup).toMatch(/<h1 id="inventory-heading"[^>]*>Inventário<\/h1>/);
    expect(markup).not.toContain("Ficha selecionada");
    expect(markup).not.toContain("Alterações salvas automaticamente");
    expect(markup).not.toContain("/dashboard/campanhas");
    expect(source).toContain('id="alternate-vehicle-base"');
    expect(source).toContain("Custo normal do veículo (EP)");
    expect(source).toContain('id="vehicle-passenger-capacity"');
    expect(source).toContain("Passageiros (além do operador)");
    expect(source).toContain("Handbook não define capacidade por");
    expect(source).toContain("headquartersProfile");
    expect(source).toContain("<HeadquartersProfileFields");
    const headquartersFields = readFileSync(new URL("./inventory-headquarters-fields.tsx", import.meta.url), "utf8");
    expect(headquartersFields).toContain('id="headquarters-size"');
  });

  it("requires the full point cost when an additional vehicle is linked to a base", () => {
    const result = validateAssetDraft(
      {
        kind: "equipment",
        name: "Motocicleta",
        pointCost: "1",
        descriptors: "",
        notes: "",
        linkedPowerIds: [],
        vehicleProfile: {
          kind: "vehicle",
          size: "medium",
          strength: "1",
          speed: [{ mode: "ground", effectId: "speed-moto", rank: "6" }],
          defense: "2",
          toughness: "5",
          features: "",
        },
        alternateVehicleBaseAssetId: "vehicle-1",
        alternateVehicleFullPointCost: "",
      },
      sheetContextRef.current.state.assets,
    );

    expect(result.alternateVehicle).toContain("custo normal");
  });
});
