import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import type { Effect, Power } from "../../powers";
import { projectCharacterToughness } from "./project-character-toughness";

const protectionEffect: Effect = {
  id: "protecao",
  name: "Proteção",
  baseCost: 1,
  description: "Bônus de Toughness",
  category: "defesa",
  action: "nenhuma",
  range: "pessoal",
  duration: "permanente",
};

const protectionPower: Power = {
  id: "protection-1",
  name: "Armadura",
  effects: [protectionEffect],
  rank: 2,
  descriptors: [],
  modifiers: [],
  effectOptions: { protecao: { rank: 4 } },
};

const sustainedProtectionPower: Power = {
  ...protectionPower,
  id: "protection-sustained-1",
  effectOptions: { protecao: { rank: 6, duration: "sustentado" } },
};

const imperviousProtectionPower: Power = {
  ...protectionPower,
  id: "protection-impervious-1",
  modifiers: [
    {
      id: "impervious-1",
      modifierId: "impenetravel",
      modifier: {
        id: "impenetravel",
        name: "Impenetrável",
        type: "extra",
        costPerRank: 1,
        description: "Ignora efeitos de baixa graduação.",
      },
      options: { rank: 9 },
    },
  ],
};

function createSessionWithCondition(conditionId: string) {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: `${conditionId}:villain-1`,
      participantId: "villain-1",
      conditionId,
      label: conditionId,
      components: ["condition"],
    },
  }).state;
}

const baseInput = {
  attributes: [{ id: "VIG", value: 3 }],
  defenses: {
    aparar: 0,
    esquiva: 0,
    fortitude: 0,
    resistencia: 1,
    vontade: 0,
  },
};

describe("projectCharacterToughness", () => {
  it("adds permanent Protection using the effective effect rank", () => {
    const projection = projectCharacterToughness({
      ...baseInput,
      powers: [protectionPower],
    });

    expect(projection.base.total).toBe(4);
    expect(projection.protection).toBe(4);
    expect(projection.defensiveRoll).toBe(0);
    expect(projection.total).toBe(8);
  });

  it("projects Impervious ranks from permanent Protection", () => {
    const projection = projectCharacterToughness({
      ...baseInput,
      powers: [imperviousProtectionPower],
    });

    expect(projection.impervious).toBe(9);
  });

  it("adds active Defensive Roll ranks", () => {
    const projection = projectCharacterToughness({
      ...baseInput,
      advantages: [
        { id: "advantage-1", advantageId: "rolamento_defensivo", ranks: 2 },
      ],
    });

    expect(projection.defensiveRoll).toBe(2);
    expect(projection.defensiveRollActive).toBe(true);
    expect(projection.total).toBe(6);
  });

  it.each([
    "vulneravel",
    "vulnerable",
    "surpreso",
    "surprised",
    "indefeso",
    "defenseless",
    "incapacitado",
    "moribundo",
    "incapacitated",
    "dying",
    "bound",
    "restrained",
  ])("suppresses Defensive Roll while %s", (conditionId) => {
    const projection = projectCharacterToughness({
      ...baseInput,
      advantages: [
        { id: "advantage-1", advantageId: "rolamento_defensivo", ranks: 2 },
      ],
      session: createSessionWithCondition(conditionId),
      participantId: "villain-1",
    });

    expect(projection.defensiveRoll).toBe(0);
    expect(projection.defensiveRollActive).toBe(false);
    expect(projection.total).toBe(4);
  });

  it("projects weakened VIG into the base without mutating the input", () => {
    const input = {
      ...baseInput,
      advantages: [
        { id: "advantage-1", advantageId: "rolamento_defensivo", ranks: 2 },
      ],
      session: createSessionWithCondition("vulneravel"),
      participantId: "villain-1",
    };
    const before = structuredClone(input);
    const weakenedSession = applySessionEvent(input.session, {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "weaken-vigor",
        participantId: "villain-1",
        traitId: "VIG",
        points: 2,
        maximum: 5,
      },
    }).state;

    const projection = projectCharacterToughness({
      ...input,
      session: weakenedSession,
    });

    expect(projection.base.total).toBe(2);
    expect(projection.total).toBe(2);
    expect(input).toEqual(before);
  });

  it("does not presume sustained Protection is active", () => {
    const projection = projectCharacterToughness({
      ...baseInput,
      powers: [sustainedProtectionPower],
    });

    expect(projection.protection).toBe(0);
    expect(projection.total).toBe(4);
  });
});
