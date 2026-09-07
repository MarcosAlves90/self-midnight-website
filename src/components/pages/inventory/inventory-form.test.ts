import { describe, expect, it } from "vitest";
import {
  createCharacterAssetFromDraft,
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
});
