import { describe, expect, it } from "vitest";

import type { Power } from "@/modules/powers";
import { resolveCharacterRegeneration } from "./resolve-character-regeneration";

const regenerationEffect = {
  id: "regeneracao",
  name: "Regeneração",
  baseCost: 1,
  description: "Recuperação automática",
  category: "defesa" as const,
  action: "nenhuma" as const,
  range: "pessoal" as const,
  duration: "permanente" as const,
};

function power(
  id: string,
  rank: number,
  overrides: Partial<Power> = {},
): Power {
  return {
    id,
    name: id,
    effects: [regenerationEffect],
    rank,
    descriptors: [],
    modifiers: [],
    ...overrides,
  };
}

describe("resolveCharacterRegeneration", () => {
  it("resolves the canonical base profile", () => {
    expect(resolveCharacterRegeneration({ powers: [power("regen", 5)] })).toEqual(
      {
        powerId: "regen",
        effectId: "regeneracao",
        rank: 5,
      },
    );
  });

  it("selects the highest compatible rank with a deterministic tie break", () => {
    expect(
      resolveCharacterRegeneration({
        powers: [power("zeta", 5), power("alpha", 5), power("higher", 7)],
      }),
    ).toEqual({
      powerId: "higher",
      effectId: "regeneracao",
      rank: 7,
    });

    expect(
      resolveCharacterRegeneration({
        powers: [power("zeta", 5), power("alpha", 5)],
      }),
    ).toEqual({
      powerId: "alpha",
      effectId: "regeneracao",
      rank: 5,
    });
  });

  it("accepts one Persistent modifier targeted to Regeneration", () => {
    const persistent = {
      id: "persistent-1",
      modifierId: "persistente",
      modifier: {
        id: "persistente",
        name: "Persistente",
        type: "extra" as const,
        costPerRank: 1,
        isFlat: true,
        appliesTo: ["cura", "regeneracao"],
        description: "Permite recuperar dano Incurável.",
      },
      appliesTo: ["regeneracao"],
    };

    expect(
      resolveCharacterRegeneration({
        powers: [power("persistent", 5, { modifiers: [persistent] })],
      }),
    ).toEqual({
      powerId: "persistent",
      effectId: "regeneracao",
      rank: 5,
      persistent: true,
    });
  });

  it("omits a profile with duplicate Persistent applications", () => {
    const persistent = {
      id: "persistent-1",
      modifierId: "persistente",
      modifier: {
        id: "persistente",
        name: "Persistente",
        type: "extra" as const,
        costPerRank: 1,
        isFlat: true,
        appliesTo: ["cura", "regeneracao"],
        description: "Permite recuperar dano Incurável.",
      },
      appliesTo: ["regeneracao"],
    };

    expect(
      resolveCharacterRegeneration({
        powers: [
          power("duplicate", 5, {
            modifiers: [persistent, { ...persistent, id: "persistent-2" }],
          }),
        ],
      }),
    ).toBeUndefined();
  });

  it("omits profiles changed by modifiers or effect options", () => {
    const globalModifier = {
      id: "source-1",
      modifierId: "fonte",
      modifier: {
        id: "fonte",
        name: "Fonte",
        type: "falha" as const,
        costPerRank: -1,
        description: "Fonte limitada",
      },
    };

    expect(
      resolveCharacterRegeneration({
        powers: [
          power("with-modifier", 5, { modifiers: [globalModifier] }),
          power("with-action-override", 4, {
            effectOptions: { regeneracao: { action: "padrao" } },
          }),
        ],
      }),
    ).toBeUndefined();
  });

  it("returns no profile when the effect has rank zero or is absent", () => {
    expect(
      resolveCharacterRegeneration({ powers: [power("zero", 0)] }),
    ).toBeUndefined();
    expect(resolveCharacterRegeneration({ powers: [] })).toBeUndefined();
  });
});
