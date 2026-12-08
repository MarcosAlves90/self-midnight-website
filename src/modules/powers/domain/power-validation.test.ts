import { EFFECTS } from "@/lib/powers/effects";
import { COMMON_EXTRAS } from "@/lib/powers/modifiers";
import { describe, expect, it } from "vitest";

import {
  checkPowerLimitDomain,
  getPowerLimitEvaluations,
  getPowerReactionTriggerViolations,
  isReactionActionCompatible,
} from "./power-validation";
import type { Effect, Modifier, ModifierInstance, Power } from "./types";
import { getPowerReactionActionViolations } from "./power-validation";

const attackEffect = {
  id: "dano",
  name: "Dano",
  baseCost: 2,
  description: "",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
} satisfies Effect;

const perceptionEffect = {
  ...attackEffect,
  id: "dano",
  range: "percepcao",
} satisfies Effect;

const makePower = (effect: Effect, rank: number): Power => ({
  id: "power-1",
  name: "Rajada",
  effects: [effect],
  rank,
  descriptors: [],
  modifiers: [],
});

const reactionModifier = {
  id: "reacao",
  name: "Reação",
  type: "extra",
  costPerRank: 1,
  description: "Muda a ação do efeito para reação.",
} satisfies Modifier;

const reactionInstance = (appliesTo?: string[]): ModifierInstance => ({
  id: "reaction-1",
  modifierId: reactionModifier.id,
  modifier: reactionModifier,
  appliesTo,
});

describe("power limit validation", () => {
  it("usa effectOptions.range como alcance efetivo ao calcular limite", () => {
    const power: Power = {
      ...makePower(attackEffect, 11),
      effectOptions: {
        dano: { range: "percepcao" },
      },
    };

    expect(getPowerLimitEvaluations(power, 10)).toEqual([
      {
        effectId: "dano",
        path: "powers[0].effects[0]",
        rank: 11,
        range: "percepcao",
        limit: 10,
        status: "exceeded",
      },
    ]);
  });

  it("marca poder como acima ou dentro do limite quando o limite é calculável", () => {
    expect(
      getPowerLimitEvaluations(makePower(perceptionEffect, 11), 10),
    ).toEqual([
      {
        effectId: "dano",
        path: "powers[0].effects[0]",
        rank: 11,
        range: "percepcao",
        limit: 10,
        status: "exceeded",
      },
    ]);
    expect(
      getPowerLimitEvaluations(makePower(perceptionEffect, 10), 10),
    ).toEqual([
      {
        effectId: "dano",
        path: "powers[0].effects[0]",
        rank: 10,
        range: "percepcao",
        limit: 10,
        status: "within",
      },
    ]);
  });

  it("mantém checkPowerLimitDomain como wrapper booleano compatível", () => {
    expect(checkPowerLimitDomain(makePower(perceptionEffect, 11), 10)).toBe(
      true,
    );
    expect(checkPowerLimitDomain(makePower(perceptionEffect, 10), 10)).toBe(
      false,
    );
  });

  it.each(["rapidez", "protecao", "crescimento", "velocidade"])(
    "does not cap an individual %s rank without an attack or resistance",
    (id) => {
      const effect = EFFECTS.find((item) => item.id === id)!;
      expect(getPowerLimitEvaluations(makePower(effect, 12), 10)).toEqual([
        expect.objectContaining({ effectId: id, status: "uncapped" }),
      ]);
    },
  );

  it("never treats a Deflect rank as an unconditional defense", () => {
    const effect = EFFECTS.find((item) => item.id === "deflexao")!;
    expect(getPowerLimitEvaluations(makePower(effect, 12), 10)[0]).toMatchObject({
      status: "not-evaluable", reason: "defense-profile",
    });
  });

  it("requires an attack profile for ordinary Nullify, regardless of category", () => {
    const effect = EFFECTS.find((item) => item.id === "nulificar")!;
    const power = makePower(effect, 11);
    expect(effect.category).toBe("controle");
    expect(getPowerLimitEvaluations(power, 10)[0]).toMatchObject({
      status: "not-evaluable",
      reason: "attack-profile",
    });
    expect(getPowerLimitEvaluations({
      ...power, effectOptions: { nulificar: { range: "percepcao" } },
    }, 10)[0]).toMatchObject({ status: "exceeded", limit: 10 });
  });

  it("uses effective effect rank and applies Area only to eligible targets", () => {
    const area = COMMON_EXTRAS.find((modifier) => modifier.id === "area")!;
    const weaken = EFFECTS.find((effect) => effect.id === "enfraquecer")!;
    const power: Power = {
      ...makePower(attackEffect, 9),
      effects: [attackEffect, weaken],
      effectOptions: { dano: { rank: 11 } },
      modifiers: [
        { id: "a", modifierId: area.id, modifier: area, appliesTo: ["dano"], options: { rank: 1 } },
      ],
    };
    expect(getPowerLimitEvaluations(power, 10)).toEqual([
      expect.objectContaining({ effectId: "dano", status: "exceeded", rank: 11, limit: 10 }),
      expect.objectContaining({ effectId: "enfraquecer", status: "not-evaluable", reason: "attack-profile" }),
    ]);
    power.effectOptions!.dano!.rank = 10;
    expect(getPowerLimitEvaluations(power, 10)[0]).toMatchObject({ status: "within", limit: 10 });
  });

  it("checks alternative profiles at their own path and does not guess unknown effects", () => {
    const unknown = { ...attackEffect, id: "custom" };
    const power = {
      ...makePower(unknown, 12),
      alternatives: [makePower(perceptionEffect, 11)],
    };
    expect(getPowerLimitEvaluations(power, 10, 2)).toEqual([
      expect.objectContaining({ status: "not-evaluable", reason: "unknown-effect", path: "powers[2].effects[0]" }),
      expect.objectContaining({ status: "exceeded", limit: 10, path: "powers[2].alternatives[0].effects[0]" }),
    ]);
  });

  it.each(["movimento", "nenhuma", "reacao"] as const)(
    "reports Reaction on unsupported effective action %s",
    (action) => {
      const power = {
        ...makePower({ ...attackEffect, action }, 4),
        modifiers: [reactionInstance([attackEffect.id])],
      };

      expect(getPowerReactionActionViolations(power)).toEqual([
        {
          effectId: attackEffect.id,
          modifierIndex: 0,
          path: "powers[0].modifiers[0]",
          action,
        },
      ]);
    },
  );

  it.each(["padrao", "livre"] as const)(
    "accepts Reaction on supported effective action %s",
    (action) => {
      const power = {
        ...makePower({ ...attackEffect, action }, 4),
        modifiers: [reactionInstance([attackEffect.id])],
      };

      expect(getPowerReactionActionViolations(power)).toEqual([]);
    },
  );

  it.each(["movimento", "reacao", "nenhuma"] as const)(
    "marks %s as incompatible with Reaction",
    (action) => {
      expect(isReactionActionCompatible(action)).toBe(false);
    },
  );

  it("uses effectOptions.action and respects modifier scope", () => {
    const secondEffect = {
      ...attackEffect,
      id: "effect-2",
      action: "livre",
    } satisfies Effect;
    const power: Power = {
      ...makePower(attackEffect, 4),
      effects: [attackEffect, secondEffect],
      effectOptions: { [attackEffect.id]: { action: "movimento" } },
      modifiers: [reactionInstance([secondEffect.id])],
    };

    expect(getPowerReactionActionViolations(power)).toEqual([]);
  });

  it("reports a missing trigger for an intrinsic Reaction effect", () => {
    const power = makePower({ ...attackEffect, action: "reacao" }, 4);

    expect(getPowerReactionTriggerViolations(power)).toEqual([
      {
        effectId: attackEffect.id,
        path: "powers[0].effectOptions.dano.reactionTrigger",
      },
    ]);
  });

  it("reports a missing trigger for a Reaction extra and accepts a configured one", () => {
    const power = {
      ...makePower(attackEffect, 4),
      modifiers: [reactionInstance([attackEffect.id])],
    };

    expect(getPowerReactionTriggerViolations(power)).toHaveLength(1);
    expect(
      getPowerReactionTriggerViolations({
        ...power,
        effectOptions: {
          [attackEffect.id]: {
            reactionTrigger: {
              kind: "attacked",
              description: "quando o usuário é atacado",
            },
          },
        },
      }),
    ).toEqual([]);
  });
});
