import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import { createSessionState } from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import {
  executePowerSplitWithWeaken,
  type PowerSplitWeakenRequest,
} from "./execute-power-attack-split-weaken";
import { executeConcentrationPowerWeaken } from "./execute-concentration-power-weaken";

const effect: Effect = {
  id: "enfraquecer",
  name: "Enfraquecer",
  baseCost: 1,
  description: "Reduz uma característica",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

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

const progressiveModifier: ModifierInstance = {
  id: "progressive-1",
  modifierId: "progressiva",
  modifier: {
    id: "progressiva",
    name: "Progressiva",
    type: "extra",
    costPerRank: 2,
    description: "Aumenta a perda com manutenção.",
  },
};

const concentrationModifier: ModifierInstance = {
  id: "concentration-1",
  modifierId: "concentracao-enfraquecer",
  modifier: {
    id: "concentracao-enfraquecer",
    name: "Concentração",
    type: "extra",
    costPerRank: 1,
    appliesTo: ["enfraquecer"],
    description: "Exige manutenção.",
  },
};

const secondaryEffectModifier: ModifierInstance = {
  id: "secondary-effect-1",
  modifierId: "efeito-secundario",
  modifier: {
    id: "efeito-secundario",
    name: "Efeito Secundário",
    type: "extra",
    costPerRank: 1,
    description: "Repete o efeito na rodada seguinte.",
  },
};

const power: Power = {
  id: "split-weaken-power-1",
  name: "Dreno dividido",
  effects: [effect],
  rank: 5,
  descriptors: [],
  modifiers: [splitModifier],
  effectOptions: {
    enfraquecer: {
      enfraquecerResistencia: "fortitude",
      enfraquecerAlvo: "forca",
    },
  },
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

function target(targetId: string, rank: number) {
  return {
    targetId,
    targetDefense: { label: "Esquiva", value: 10, kind: "defesa" as const },
    rank,
    traitId: "forca",
    resistanceModifiers: [],
  };
}

function request(
  overrides: Partial<PowerSplitWeakenRequest> = {},
): PowerSplitWeakenRequest {
  return {
    power,
    actorId: "hero-1",
    rule: { effectId: "enfraquecer", actionType: "standard" },
    modifiers: [],
    targets: [target("villain-1", 2), target("villain-2", 3)],
    ...overrides,
  };
}

function advanceToNextHeroTurn(
  encounter: ReturnType<typeof createStartedEncounter>,
) {
  let current = encounter;
  for (let index = 0; index < 3; index += 1) {
    current = applyEncounterEvent(current, { type: "advance-turn" }).state;
  }
  return current;
}

describe("executePowerSplitWithWeaken", () => {
  it("uses each target rank for resistance and point loss", () => {
    const roller = vi
      .fn()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20);

    const result = executePowerSplitWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request(),
      roller,
    );

    expect(result.attacks.map((attack) => attack.rank)).toEqual([2, 3]);
    expect(
      result.attacks.map((attack) => attack.resistance?.request.difficulty),
    ).toEqual([
      { label: "CD de Enfraquecer", value: 12, kind: "cd" },
      { label: "CD de Enfraquecer", value: 13, kind: "cd" },
    ]);
    expect(result.attacks[0].status).toBe("weakened");
    expect(result.attacks[0].lostPoints).toBe(2);
    expect(result.attacks[0].weakenedTrait).toMatchObject({
      traitId: "forca",
      maximum: 2,
      points: 2,
    });
    expect(result.attacks[1].status).toBe("resisted");
    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    expect(roller).toHaveBeenCalledTimes(4);
  });

  it("publishes Concentration requests and maintains a Split target at its reduced rank", () => {
    const initial = executePowerSplitWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: { ...power, modifiers: [splitModifier, concentrationModifier] },
      }),
      vi
        .fn()
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(11)
        .mockReturnValueOnce(20),
    );

    expect(initial.concentrationWeakens).toHaveLength(1);
    const concentration = initial.concentrationWeakens[0];
    if (concentration === undefined) throw new Error("missing concentration");
    expect(concentration.targetId).toBe("villain-1");
    expect(initial.attacks[0].concentration).toEqual(concentration);
    expect(initial.attacks[0].weakenedTrait).toMatchObject({ maximum: 2 });

    const maintenance = executeConcentrationPowerWeaken(
      advanceToNextHeroTurn(initial.encounter),
      initial.session,
      concentration,
      vi.fn(() => 1),
    );

    expect(maintenance.resistance.request.difficulty).toEqual({
      label: "CD de Enfraquecer",
      value: 12,
      kind: "cd",
    });
    expect(maintenance.status).toBe("maintained");
    expect(maintenance.weakenedTrait.maximum).toBe(2);
  });

  it("schedules Progressive Weaken at each target's allocated rank", () => {
    const progressivePower: Power = {
      ...power,
      id: "split-weaken-progressive-power-1",
      modifiers: [splitModifier, progressiveModifier],
    };

    const result = executePowerSplitWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({ power: progressivePower }),
      vi
        .fn()
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(1),
    );

    expect(result.attacks.map((entry) => entry.status)).toEqual([
      "weakened",
      "weakened",
    ]);
    expect(result.progressiveWeakenSchedules).toHaveLength(2);
    expect(
      result.progressiveWeakenSchedules.map(
        (schedule) => schedule.request.targetId,
      ),
    ).toEqual(["villain-1", "villain-2"]);
    expect(
      result.progressiveWeakenSchedules.map(
        (schedule) => schedule.request.power.rank,
      ),
    ).toEqual([2, 3]);
    expect(
      result.attacks.map((entry) => entry.progressiveWeakenSchedule),
    ).toEqual(result.progressiveWeakenSchedules);
    expect(result.request.power.rank).toBe(5);
  });

  it("keeps a miss free of resistance while later targets continue", () => {
    const roller = vi
      .fn()
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(20);

    const result = executePowerSplitWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request(),
      roller,
    );

    expect(result.attacks[0].attack.resolution.outcome).toBe("miss");
    expect(result.attacks[0].resistance).toBeNull();
    expect(result.attacks[0].weakenedTrait).toBeNull();
    expect(result.attacks[1].attack.resolution.outcome).toBe("hit");
    expect(result.attacks[1].resistance).not.toBeNull();
    expect(roller).toHaveBeenCalledTimes(3);
  });

  it("emits one reduced-rank Secondary Effect schedule per hit", () => {
    const roller = vi.fn(() => 20);
    const result = executePowerSplitWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: {
          ...power,
          modifiers: [splitModifier, secondaryEffectModifier],
        },
      }),
      roller,
    );

    expect(result.attacks.map((attack) => attack.rank)).toEqual([2, 3]);
    expect(
      result.attacks.map((attack) => attack.secondaryEffect?.effectRank),
    ).toEqual([2, 3]);
    expect(
      result.secondaryEffectSchedules.map((schedule) => schedule.dueTurnKey),
    ).toEqual(["2:hero-1", "2:hero-1"]);
    expect(result.secondaryWeakens).toHaveLength(2);
  });

  it("does not schedule a Secondary Effect for a miss", () => {
    const roller = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(20);
    roller.mockReturnValueOnce(20);
    const result = executePowerSplitWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: {
          ...power,
          modifiers: [splitModifier, secondaryEffectModifier],
        },
      }),
      roller,
    );

    expect(result.attacks[0].secondaryEffect).toBeUndefined();
    expect(result.secondaryEffectSchedules).toHaveLength(1);
    expect(result.secondaryEffectSchedules[0].request.use.targetId).toBe(
      "villain-2",
    );
  });

  it("propagates each target recovery policy to its weakened trait", () => {
    const result = executePowerSplitWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        targets: [
          { ...target("villain-1", 2), recoveryPolicy: "manual" },
          target("villain-2", 3),
        ],
      }),
      vi
        .fn()
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(20),
    );

    expect(result.attacks[0].weakenedTrait).toMatchObject({
      recoveryPolicy: "manual",
    });
    expect(result.attacks[1].weakenedTrait).toBeNull();
  });

  it("does not publish Concentration for a miss or resisted target", () => {
    const result = executePowerSplitWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: { ...power, modifiers: [splitModifier, concentrationModifier] },
      }),
      vi
        .fn()
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(20),
    );

    expect(result.attacks[0].status).toBe("miss");
    expect(result.attacks[1].status).toBe("resisted");
    expect(result.concentrationWeakens).toEqual([]);
  });

  it.each([
    ["Concentration", concentrationModifier, "does not support concentration"],
  ] as Array<[string, ModifierInstance, string]>)(
    "accepts %s without rejecting before rolling",
    (_label, modifier, _message) => {
      const roller = vi.fn(() => 20);

      expect(() =>
        executePowerSplitWithWeaken(
          createStartedEncounter(),
          createSessionState(),
          request({
            power: { ...power, modifiers: [splitModifier, modifier] },
          }),
          roller,
        ),
      ).not.toThrow();
      expect(roller).toHaveBeenCalled();
    },
  );
});
