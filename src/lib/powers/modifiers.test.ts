import { describe, expect, it } from "vitest";

import { EFFECT_SPECIFIC_EXTRAS, EFFECT_SPECIFIC_FLAWS } from "./modifiers";

describe("power modifier catalog", () => {
  it("exposes Empático as a Cure-specific flaw", () => {
    expect(EFFECT_SPECIFIC_FLAWS).toContainEqual({
      id: "empatico",
      name: "Empático",
      type: "falha",
      costPerRank: -1,
      appliesTo: ["cura"],
      description: expect.any(String),
    });
  });

  it("exposes Restorativo as a Cure-specific extra", () => {
    expect(EFFECT_SPECIFIC_EXTRAS).toContainEqual(
      expect.objectContaining({
        id: "restaurativo",
        appliesTo: ["cura"],
      }),
    );
  });

  it("exposes Persistente for Cure and Regeneration with effect-specific pricing", () => {
    expect(EFFECT_SPECIFIC_EXTRAS).toContainEqual(
      expect.objectContaining({
        id: "persistente",
        appliesTo: ["cura", "regeneracao"],
        pricingByEffect: {
          cura: { costPerRank: 1, isFlat: true },
          regeneracao: {
            costPerRank: 1,
            isFlat: false,
            rankBasis: "effect",
          },
        },
      }),
    );
  });

  it("exposes Fonte as a Regeneration-specific flaw with effect-rank pricing", () => {
    expect(EFFECT_SPECIFIC_FLAWS).toContainEqual(
      expect.objectContaining({
        id: "fonte",
        name: "Fonte",
        type: "falha",
        costPerRank: -1,
        appliesTo: ["regeneracao"],
        pricingByEffect: {
          regeneracao: {
            costPerRank: -1,
            isFlat: false,
            rankBasis: "effect",
          },
        },
      }),
    );
  });

  it("exposes Effortless as a Nullify-specific extra", () => {
    const effortless = EFFECT_SPECIFIC_EXTRAS.find(
      (modifier) => modifier.id === "sem-esforco",
    );

    expect(effortless).toEqual(
      expect.objectContaining({
        name: "Sem Esforço",
        type: "extra",
        costPerRank: 1,
        description: expect.any(String),
      }),
    );
    expect(effortless?.appliesTo).toContain("nulificar");
  });

  it("exposes Concentration as a Nullify-specific extra", () => {
    expect(EFFECT_SPECIFIC_EXTRAS).toContainEqual(
      expect.objectContaining({
        id: "concentracao-nulificar",
        name: "Concentração",
        type: "extra",
        costPerRank: 1,
        appliesTo: ["nulificar"],
        description: expect.any(String),
      }),
    );
  });

  it("exposes Precise as a Nullify-specific extra", () => {
    expect(EFFECT_SPECIFIC_EXTRAS).toContainEqual(
      expect.objectContaining({
        id: "preciso-nulificar",
        name: "Preciso",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        appliesTo: ["nulificar"],
        description: expect.any(String),
      }),
    );
  });

  it("exposes Sustained as a Nullify-specific extra", () => {
    expect(EFFECT_SPECIFIC_EXTRAS).toContainEqual(
      expect.objectContaining({
        id: "sustentado-nulificar",
        name: "Sustentado",
        type: "extra",
        costPerRank: 1,
        appliesTo: ["nulificar"],
        description: expect.any(String),
      }),
    );
  });

  it("exposes Randomize as a Nullify-specific extra", () => {
    expect(EFFECT_SPECIFIC_EXTRAS).toContainEqual(
      expect.objectContaining({
        id: "randomizar-nulificar",
        name: "Randomizar",
        type: "extra",
        costPerRank: 0,
        appliesTo: ["nulificar"],
        description: expect.any(String),
      }),
    );
  });

  it("exposes Affects Only Objects for Healing and Weaken", () => {
    expect(EFFECT_SPECIFIC_EXTRAS).toContainEqual({
      id: "afeta-apenas-objetos",
      name: "Afeta Apenas Objetos",
      type: "extra",
      costPerRank: 0,
      appliesTo: ["cura", "enfraquecer"],
      description: expect.any(String),
    });
  });

  it("exposes Include Self as a Damage-specific +1/rank extra", () => {
    expect(EFFECT_SPECIFIC_EXTRAS).toContainEqual({
      id: "afeta-usuario",
      name: "Afeta Usuário",
      type: "extra",
      costPerRank: 1,
      appliesTo: ["dano"],
      description: expect.stringContaining("+1 PP por graduação"),
    });
  });
});
