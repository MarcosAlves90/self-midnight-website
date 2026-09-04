import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { ModifierInstance, Power } from "../../powers";
import type { SessionState } from "../../session-state";
import {
  executePowerSplitWithDamageResistance,
  type PowerSplitDamageRequest,
} from "./execute-power-attack-split-damage";

const splitModifier: ModifierInstance = {
  id: "split-1",
  modifierId: "dividido",
  modifier: {
    id: "dividido",
    name: "Dividido",
    type: "extra",
    costPerRank: 1,
    isFlat: true,
    description: "Divide o efeito entre alvos.",
  },
};

const secondaryEffectModifier: ModifierInstance = {
  id: "secondary-1",
  modifierId: "efeito-secundario",
  modifier: {
    id: "efeito-secundario",
    name: "Efeito Secundário",
    type: "extra",
    costPerRank: 1,
    description: "Aplica novamente depois.",
  },
};

const power: Power = {
  id: "split-damage-power-1",
  name: "Impacto dividido",
  effects: [
    {
      id: "dano",
      name: "Dano",
      baseCost: 1,
      description: "Dano físico",
      category: "ataque",
      action: "padrao",
      range: "distancia",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: [],
  modifiers: [splitModifier],
};

function createStartedEncounter() {
  let encounter = createEncounterState("encounter-1");
  for (const participant of [
    { id: "hero-1", label: "Herói", initiative: 10 },
    { id: "villain-1", label: "Vilão 1", initiative: 5 },
    { id: "villain-2", label: "Vilão 2", initiative: 1 },
  ]) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant,
    }).state;
  }
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function createSession(): SessionState {
  return {
    participants: Object.fromEntries(
      ["hero-1", "villain-1", "villain-2"].map((participantId) => [
        participantId,
        {
          conditions: [],
          damage: 0,
          fatigue: 0,
          heroPoints: 1,
          extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
          temporaryModifiers: [],
        },
      ]),
    ),
  };
}

function target(targetId: string, rank: number) {
  return {
    targetId,
    targetDefense: { label: "Esquiva", value: 10, kind: "defesa" as const },
    rank,
    resistanceModifiers: [],
  };
}

function request(
  overrides: Partial<PowerSplitDamageRequest> = {},
): PowerSplitDamageRequest {
  return {
    power,
    actorId: "hero-1",
    rule: { effectId: "dano", actionType: "standard" },
    modifiers: [],
    targets: [target("villain-1", 2), target("villain-2", 3)],
    ...overrides,
  };
}

describe("executePowerSplitWithDamageResistance", () => {
  it("uses each target rank for resistance and chains one action", () => {
    const roller = vi
      .fn()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20);

    const result = executePowerSplitWithDamageResistance(
      createStartedEncounter(),
      createSession(),
      request(),
      roller,
    );

    expect(result.attacks.map((attack) => attack.rank)).toEqual([2, 3]);
    expect(
      result.attacks.map((attack) => attack.resistance?.request.difficulty),
    ).toEqual([
      { label: "CD de Resistência", value: 17, kind: "cd" },
      { label: "CD de Resistência", value: 18, kind: "cd" },
    ]);
    expect(result.attacks[0].consequence).not.toBeNull();
    expect(result.attacks[1].consequence).not.toBeNull();
    expect(
      result.session.participants["villain-1"].temporaryModifiers,
    ).toHaveLength(1);
    expect(result.session.participants["villain-1"].conditions).toEqual([
      expect.objectContaining({ conditionId: "incapacitado" }),
    ]);
    expect(result.session.participants["villain-2"].conditions).toEqual([]);
    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    expect(roller).toHaveBeenCalledTimes(4);
  });

  it("keeps a miss free of resistance while later targets continue", () => {
    const roller = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(20);
    roller.mockReturnValueOnce(20);

    const result = executePowerSplitWithDamageResistance(
      createStartedEncounter(),
      createSession(),
      request(),
      roller,
    );

    expect(result.attacks[0].attack.resolution.outcome).toBe("miss");
    expect(result.attacks[0].resistance).toBeNull();
    expect(result.attacks[0].consequence).toBeNull();
    expect(result.attacks[1].attack.resolution.outcome).toBe("hit");
    expect(result.attacks[1].resistance).not.toBeNull();
    expect(roller).toHaveBeenCalledTimes(3);
  });

  it("emits one reduced-rank Secondary Effect schedule per hit", () => {
    const roller = vi
      .fn()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(20);

    const result = executePowerSplitWithDamageResistance(
      createStartedEncounter(),
      createSession(),
      request({
        power: {
          ...power,
          modifiers: [splitModifier, secondaryEffectModifier],
        },
      }),
      roller,
    );

    expect(
      result.attacks.map((attack) => attack.secondaryEffect?.damageRank),
    ).toEqual([2, 3]);
    expect(result.secondaryEffects.map((effect) => effect.damageRank)).toEqual([
      2, 3,
    ]);
    expect(
      result.secondaryEffects.map((effect) => effect.initialTurnKey),
    ).toEqual(["1:hero-1", "1:hero-1"]);
    expect(
      result.secondaryEffects.map((effect) => effect.use.targetId),
    ).toEqual(["villain-1", "villain-2"]);
    expect(
      result.secondaryEffectSchedules.map((schedule) => schedule.dueTurnKey),
    ).toEqual(["2:hero-1", "2:hero-1"]);
  });

  it.each([
    [
      "invalid resistance modifiers",
      {
        targets: [
          {
            ...target("villain-1", 2),
            resistanceModifiers: [{ label: "", value: 1 }],
          },
          target("villain-2", 3),
        ],
      },
      "modifier label must be a non-empty string",
    ],
  ] as Array<[string, Partial<PowerSplitDamageRequest>, string]>)(
    "rejects %s before rolling",
    (_label, overrides, message) => {
      const roller = vi.fn(() => 20);

      expect(() =>
        executePowerSplitWithDamageResistance(
          createStartedEncounter(),
          createSession(),
          request(overrides),
          roller,
        ),
      ).toThrow(message);
      expect(roller).not.toHaveBeenCalled();
    },
  );
});
