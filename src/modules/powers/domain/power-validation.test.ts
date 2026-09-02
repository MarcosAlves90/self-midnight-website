import { describe, expect, it } from "vitest";

import {
  checkPowerLimitDomain,
  getPowerLimitEvaluations,
} from "./power-validation";
import type { Effect, Power } from "./types";

const attackEffect = {
  id: "damage",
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
  id: "mind-blast",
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

describe("power limit validation", () => {
  it("usa effectOptions.range como alcance efetivo ao calcular limite", () => {
    const power: Power = {
      ...makePower(attackEffect, 11),
      effectOptions: {
        damage: { range: "percepcao" },
      },
    };

    expect(getPowerLimitEvaluations(power, 10)).toEqual([
      {
        effectId: "damage",
        path: "powers[0].effects[0]",
        rank: 11,
        range: "percepcao",
        limit: 10,
        status: "exceeded",
      },
    ]);
  });

  it("marca poder como acima ou dentro do limite quando o limite é calculável", () => {
    expect(getPowerLimitEvaluations(makePower(perceptionEffect, 11), 10)).toEqual([
      {
        effectId: "mind-blast",
        path: "powers[0].effects[0]",
        rank: 11,
        range: "percepcao",
        limit: 10,
        status: "exceeded",
      },
    ]);
    expect(getPowerLimitEvaluations(makePower(perceptionEffect, 10), 10)).toEqual([
      {
        effectId: "mind-blast",
        path: "powers[0].effects[0]",
        rank: 10,
        range: "percepcao",
        limit: 10,
        status: "within",
      },
    ]);
  });

  it("mantém checkPowerLimitDomain como wrapper booleano compatível", () => {
    expect(checkPowerLimitDomain(makePower(perceptionEffect, 11), 10)).toBe(true);
    expect(checkPowerLimitDomain(makePower(perceptionEffect, 10), 10)).toBe(false);
  });
});
