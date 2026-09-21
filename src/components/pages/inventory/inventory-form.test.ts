import { describe, expect, it } from "vitest";
import {
  assetToDraft,
  createCharacterAssetFromDraft,
  createEmptyHeadquartersProfileDraft,
  createEmptyVehicleProfileDraft,
  getHeadquartersSizeEquipmentCost,
  validateAssetDraft,
  type AssetDraft,
} from "./inventory-form";

const baseDraft: AssetDraft = {
  kind: "equipment",
  name: " Kit médico ",
  pointCost: "3",
  descriptors: "resgate, tecnologia",
  notes: " Uso em campo ",
  linkedPowerIds: [],
};

describe("inventory asset form", () => {
  it("normalizes an equipment draft without power links", () => {
    expect(createCharacterAssetFromDraft(baseDraft, "asset-1")).toEqual({
      id: "asset-1",
      kind: "equipment",
      name: "Kit médico",
      pointCost: 3,
      descriptors: ["resgate", "tecnologia"],
      notes: "Uso em campo",
    });
  });

  it("keeps only selected power links for a device", () => {
    expect(
      createCharacterAssetFromDraft(
        {
          ...baseDraft,
          kind: "device",
          name: "Exotraje",
          linkedPowerIds: ["power-1", "power-2"],
        },
        "device-1",
      ),
    ).toMatchObject({
      id: "device-1",
      kind: "device",
      linkedPowerIds: ["power-1", "power-2"],
    });
  });

  it("reports the minimum invariants before saving", () => {
    expect(
      validateAssetDraft({ ...baseDraft, name: "", pointCost: "-1" }),
    ).toEqual({
      name: "Informe um nome para o ativo.",
      pointCost: "Informe um custo inteiro não negativo.",
    });
    expect(
      validateAssetDraft({
        ...baseDraft,
        kind: "device",
        linkedPowerIds: [],
      }),
    ).toEqual({
      linkedPowerIds: "Selecione ao menos um poder para o dispositivo.",
    });
  });

  it("normalizes and round-trips a vehicle operational profile", () => {
    const vehicleDraft = {
      ...baseDraft,
      name: "Carro de fuga",
      vehicleProfile: {
        kind: "vehicle" as const,
        size: "large" as const,
        strength: "4",
        speed: [
          { mode: "ground" as const, effectId: "speed", rank: "6" },
          { mode: "water" as const, effectId: "speed", rank: "4" },
        ],
        defense: "-1",
        toughness: "7",
        features: "alarme, compartimento oculto",
      },
    };

    const asset = createCharacterAssetFromDraft(vehicleDraft, "vehicle-1");

    expect(asset.profile).toEqual({
      kind: "vehicle",
      size: "large",
      strength: 4,
      speed: [
        { mode: "ground", effectId: "speed", rank: 6 },
        { mode: "water", effectId: "speed", rank: 4 },
      ],
      defense: -1,
      toughness: 7,
      features: ["alarme", "compartimento oculto"],
    });
    expect(assetToDraft(asset).vehicleProfile).toEqual(
      vehicleDraft.vehicleProfile,
    );
  });

  it("starts vehicle numeric fields from the canonical size baseline", () => {
    expect(createEmptyVehicleProfileDraft("large")).toMatchObject({
      size: "large",
      strength: "4",
      defense: "-1",
      toughness: "7",
    });
  });

  it("rejects an incomplete vehicle profile before persistence", () => {
    expect(
      validateAssetDraft({
        ...baseDraft,
        vehicleProfile: {
          kind: "vehicle",
          size: "medium",
          strength: "0",
          speed: [],
          defense: "0",
          toughness: "5",
          features: "",
        },
      }),
    ).toMatchObject({
      profile: expect.stringContaining("movimento"),
    });
  });
  it("normalizes and round-trips a headquarters operational profile", () => {
    const headquartersDraft = {
      ...baseDraft,
      name: "Base da equipe",
      headquartersProfile: {
        kind: "headquarters" as const,
        size: "large" as const,
        toughness: "8",
        features: "laboratório, oficina",
      },
    };

    const asset = createCharacterAssetFromDraft(
      headquartersDraft,
      "headquarters-1",
    );

    expect(asset.profile).toEqual({
      kind: "headquarters",
      size: "large",
      toughness: 8,
      features: ["laboratório", "oficina"],
    });
    expect(assetToDraft(asset).headquartersProfile).toEqual(
      headquartersDraft.headquartersProfile,
    );
  });

  it("starts headquarters drafts from the canonical Small and Toughness 6 values", () => {
    expect(createEmptyHeadquartersProfileDraft()).toEqual({
      kind: "headquarters",
      size: "small",
      toughness: "6",
      features: "",
    });
    expect(getHeadquartersSizeEquipmentCost("small")).toBe(0);
  });

  it("rejects invalid headquarters toughness and duplicate features", () => {
    expect(
      validateAssetDraft({
        ...baseDraft,
        headquartersProfile: {
          kind: "headquarters",
          size: "small",
          toughness: "7",
          features: "laboratório, Laboratório",
        },
      }),
    ).toMatchObject({
      profile: expect.stringContaining("Toughness"),
    });
  });
});
