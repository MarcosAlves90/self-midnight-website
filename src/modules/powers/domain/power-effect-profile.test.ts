import { describe, expect, it } from "vitest";

import type { Effect, Modifier, ModifierInstance, Power } from "./types";
import { getPowerEffectProfile } from "./power-effect-profile";

const effect: Effect = {
  id: "effect-1",
  name: "Rajada",
  baseCost: 2,
  description: "Efeito de teste",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const reactionModifier = {
  id: "reacao",
  name: "Reação",
  type: "extra",
  costPerRank: 1,
  description: "Muda a ação do efeito para reação.",
} satisfies Modifier;

const reactionInstance = (): ModifierInstance => ({
  id: "reaction-1",
  modifierId: "reacao",
  modifier: reactionModifier,
  appliesTo: ["effect-1"],
});

function createPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "power-1",
    name: "Poder de teste",
    effects: [effect],
    rank: 5,
    descriptors: [],
    modifiers: [],
    ...overrides,
  };
}

describe("power effect profile", () => {
  it("projects defaults from the power and effect", () => {
    const profile = getPowerEffectProfile(createPower(), "effect-1");

    expect(profile).toEqual({
      effectId: "effect-1",
      effect,
      rank: 5,
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    });
  });

  it("projects supported effect overrides", () => {
    const profile = getPowerEffectProfile(
      createPower({
        effectOptions: {
          "effect-1": {
            rank: 8,
            action: "movimento",
            range: "distancia",
            duration: "sustentado",
            customRule: "preserve this extension",
          },
        },
      }),
      "effect-1",
    );

    expect(profile).toMatchObject({
      rank: 8,
      action: "movimento",
      range: "distancia",
      duration: "sustentado",
    });
  });

  it.each(["padrao", "livre"] as const)(
    "derives reaction as the effective action from %s plus the Reaction extra",
    (action) => {
      const profile = getPowerEffectProfile(
        createPower({
          effects: [{ ...effect, action }],
          modifiers: [reactionInstance()],
        }),
        "effect-1",
      );

      expect(profile.action).toBe("reacao");
    },
  );

  it("preserves the configured action when Reaction does not target the effect", () => {
    const profile = getPowerEffectProfile(
      createPower({
        modifiers: [
          {
            ...reactionInstance(),
            appliesTo: ["other-effect"],
          },
        ],
      }),
      "effect-1",
    );

    expect(profile.action).toBe("padrao");
  });

  it("projects a configured reaction trigger", () => {
    const profile = getPowerEffectProfile(
      createPower({
        effects: [{ ...effect, action: "reacao" }],
        effectOptions: {
          "effect-1": {
            reactionTrigger: {
              kind: "attacked",
              description: "quando o usuário é atacado",
            },
          },
        },
      }),
      "effect-1",
    );

    expect(profile.reactionTrigger).toEqual({
      kind: "attacked",
      description: "quando o usuário é atacado",
    });
  });

  it.each([
    ["not an object", { reactionTrigger: "attacked" }, "must be an object"],
    [
      "empty kind",
      { reactionTrigger: { kind: "", description: "quando atacado" } },
      "kind must be a non-empty string",
    ],
    [
      "empty description",
      { reactionTrigger: { kind: "attacked", description: "" } },
      "description must be a non-empty string",
    ],
  ] as const)(
    "rejects a reaction trigger that is %s",
    (_label, option, message) => {
      expect(() =>
        getPowerEffectProfile(
          createPower({ effectOptions: { "effect-1": option as never } }),
          "effect-1",
        ),
      ).toThrow(`power effect reaction trigger ${message}`);
    },
  );

  it("ignores unknown effect options without mutating the power", () => {
    const power = createPower({
      effectOptions: {
        "effect-1": { customRule: { source: "campaign" } },
      },
    });
    const before = structuredClone(power);

    getPowerEffectProfile(power, "effect-1");

    expect(power).toEqual(before);
  });

  it("rejects a non-integer power rank", () => {
    expect(() =>
      getPowerEffectProfile(createPower({ rank: 1.5 }), "effect-1"),
    ).toThrow("power rank must be a non-negative integer");
  });

  it("rejects an invalid rank override", () => {
    expect(() =>
      getPowerEffectProfile(
        createPower({ effectOptions: { "effect-1": { rank: -1 } } }),
        "effect-1",
      ),
    ).toThrow("power effect rank must be a non-negative integer");
  });

  it("rejects invalid mechanical overrides", () => {
    expect(() =>
      getPowerEffectProfile(
        createPower({
          effectOptions: { "effect-1": { action: "reaction" } as never },
        }),
        "effect-1",
      ),
    ).toThrow("power effect action is invalid");

    expect(() =>
      getPowerEffectProfile(
        createPower({
          effectOptions: { "effect-1": { range: "touch" } as never },
        }),
        "effect-1",
      ),
    ).toThrow("power effect range is invalid");

    expect(() =>
      getPowerEffectProfile(
        createPower({
          effectOptions: { "effect-1": { duration: "round" } as never },
        }),
        "effect-1",
      ),
    ).toThrow("power effect duration is invalid");
  });

  it("reuses effect identity and duplicate-id validation", () => {
    const selected = getPowerEffectProfile(createPower(), "effect-1");
    expect(selected.effect).toBe(effect);

    expect(() =>
      getPowerEffectProfile(
        createPower({ effects: [effect, { ...effect, name: "Duplicado" }] }),
        "effect-1",
      ),
    ).toThrow("power effect id must be unique");
  });

  it("rejects an unknown effect id", () => {
    expect(() =>
      getPowerEffectProfile(createPower(), "missing-effect"),
    ).toThrow("power effect was not found");
  });
});
