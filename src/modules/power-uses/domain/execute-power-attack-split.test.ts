import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { ModifierInstance, Power } from "../../powers";
import {
  executeHomingMultiTargetPowerAttack,
  executePowerSplitAttack,
  type PowerHomingMultiTargetAttackRequest,
  type PowerSplitAttackRequest,
} from "./execute-power-attack-split";

const splitModifier = (id: string): ModifierInstance => ({
  id,
  modifierId: "dividido",
  modifier: {
    id: "dividido",
    name: "Dividido",
    type: "extra",
    costPerRank: 1,
    isFlat: true,
    description: "Divide o efeito entre alvos.",
  },
});

const power: Power = {
  id: "split-power-1",
  name: "Rajada dividida",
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
  modifiers: [splitModifier("split-1")],
};

const powerWithTwoSplits: Power = {
  ...power,
  id: "split-power-2",
  modifiers: [splitModifier("split-1"), splitModifier("split-2")],
};

const powerWithHoming: Power = {
  ...power,
  id: "split-homing-power-1",
  modifiers: [
    ...power.modifiers,
    {
      id: "homing-1",
      modifierId: "teleguiado",
      modifier: {
        id: "teleguiado",
        name: "Teleguiado",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        description: "Tenta novamente.",
      },
    } satisfies ModifierInstance,
    {
      id: "homing-2",
      modifierId: "teleguiado",
      modifier: {
        id: "teleguiado",
        name: "Teleguiado",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        description: "Tenta novamente.",
      },
    } satisfies ModifierInstance,
  ],
};

function createStartedEncounter() {
  let encounter = createEncounterState("encounter-1");
  for (const participant of [
    { id: "hero-1", label: "Herói", initiative: 10 },
    { id: "villain-1", label: "Vilão 1", initiative: 5 },
    { id: "villain-2", label: "Vilão 2", initiative: 1 },
    { id: "villain-3", label: "Vilão 3", initiative: 0 },
  ]) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant,
    }).state;
  }
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function target(targetId: string, value = 10) {
  return {
    targetId,
    targetDefense: { label: "Esquiva", value, kind: "defesa" as const },
  };
}

function request(
  overrides: Partial<PowerSplitAttackRequest> = {},
): PowerSplitAttackRequest {
  return {
    power,
    actorId: "hero-1",
    rule: { effectId: "dano", actionType: "standard" },
    modifiers: [],
    targets: [
      { ...target("villain-1"), rank: 2 },
      { ...target("villain-2"), rank: 3 },
    ],
    ...overrides,
  };
}

function advanceToHeroTurn(
  encounter: ReturnType<typeof createStartedEncounter>,
) {
  let current = encounter;
  for (let index = 0; index < 4; index += 1) {
    current = applyEncounterEvent(current, { type: "advance-turn" }).state;
  }
  return current;
}

describe("executePowerSplitAttack", () => {
  it("uses one attack check for every target and spends one action", () => {
    const roller = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(20);

    const result = executePowerSplitAttack(
      createStartedEncounter(),
      request({
        targets: [
          { ...target("villain-1", 10), rank: 2 },
          { ...target("villain-2", 15), rank: 3 },
        ],
      }),
      roller,
    );

    expect(result.attacks.map((attack) => attack.targetId)).toEqual([
      "villain-1",
      "villain-2",
    ]);
    expect(result.attacks.map((attack) => attack.rank)).toEqual([2, 3]);
    expect(result.attacks.map((attack) => attack.resolution.outcome)).toEqual([
      "hit",
      "miss",
    ]);
    expect(
      result.attacks.map((attack) => attack.resolution.check.request.d20),
    ).toEqual([10, 10]);
    expect(
      result.attacks.map(
        (attack) => attack.resolution.check.request.target.value,
      ),
    ).toEqual([10, 15]);
    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    expect(result.encounter.actionsByParticipant["hero-1"]).toMatchObject({
      standard: 0,
      move: 1,
      free: 1,
    });
  });

  it("preserves action nature on every target resolution", () => {
    const result = executePowerSplitAttack(
      createStartedEncounter(),
      request({ actionNature: "mental" }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(15),
    );

    expect(result.action).toMatchObject({ actionNature: "mental" });
  });

  it("preserves the Fighting check trait on every target resolution", () => {
    const result = executePowerSplitAttack(
      createStartedEncounter(),
      request({ checkTrait: "fighting" }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(15),
    );

    expect(
      result.attacks.map(
        (attack) => attack.resolution.check.request.checkTrait,
      ),
    ).toEqual(["fighting", "fighting"]);
  });

  it("allows one extra target for each additional Split application", () => {
    const result = executePowerSplitAttack(
      createStartedEncounter(),
      request({
        power: powerWithTwoSplits,
        targets: [
          { ...target("villain-1"), rank: 1 },
          { ...target("villain-2"), rank: 2 },
          { ...target("villain-3"), rank: 2 },
        ],
      }),
      vi.fn().mockReturnValue(10),
    );

    expect(result.attacks).toHaveLength(3);
    expect(result.attacks.map((attack) => attack.rank)).toEqual([1, 2, 2]);
  });

  it("publishes Homing with the reduced rank of each missed Split target", () => {
    const roller = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(20);
    const initial = executePowerSplitAttack(
      createStartedEncounter(),
      request({
        power: powerWithHoming,
        targets: [
          { ...target("villain-1", 15), rank: 2 },
          { ...target("villain-2", 10), rank: 3 },
        ],
      }),
      roller,
    );

    expect(initial.homing).toMatchObject({
      attemptsRemaining: 2,
      nextTurnKey: "2:hero-1",
    });
    expect(initial.homing?.uses).toHaveLength(1);
    expect(initial.homing?.uses[0]).toMatchObject({
      use: { targetId: "villain-1" },
      effectRank: 2,
    });
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("executes a selected Split Homing retry as one free action", () => {
    const initial = executePowerSplitAttack(
      createStartedEncounter(),
      request({
        power: powerWithHoming,
        targets: [
          { ...target("villain-1", 15), rank: 2 },
          { ...target("villain-2", 10), rank: 3 },
        ],
      }),
      vi.fn().mockReturnValueOnce(10),
    );

    const retry = executeHomingMultiTargetPowerAttack(
      advanceToHeroTurn(initial.encounter),
      initial.homing as PowerHomingMultiTargetAttackRequest,
      "villain-1",
      () => 20,
    );

    expect(retry.attack.execution.resolution.outcome).toBe("hit");
    expect(retry.attack.execution.action).toMatchObject({
      actionType: "free",
      participantId: "hero-1",
    });
    expect(retry.homing).toBeUndefined();
  });

  it.each([
    [
      "without Split",
      { power: { ...power, modifiers: [] } },
      "split requires divided modifier",
    ],
    [
      "too many targets",
      {
        targets: [
          { ...target("villain-1"), rank: 1 },
          { ...target("villain-2"), rank: 2 },
          { ...target("villain-3"), rank: 2 },
        ],
      },
      "split target count exceeds modifier capacity",
    ],
    [
      "rank below one",
      {
        targets: [
          { ...target("villain-1"), rank: 0 },
          { ...target("villain-2"), rank: 5 },
        ],
      },
      "split target rank must be a positive integer",
    ],
    [
      "rank total mismatch",
      {
        targets: [
          { ...target("villain-1"), rank: 1 },
          { ...target("villain-2"), rank: 1 },
        ],
      },
      "split target ranks must equal effect rank",
    ],
    [
      "reaction composition",
      { rule: { effectId: "dano", actionType: "reaction" } },
      "split reaction is not supported",
    ],
  ] as Array<[string, Partial<PowerSplitAttackRequest>, string]>)(
    "rejects %s before rolling",
    (_label, overrides, message) => {
      const roller = vi.fn(() => 20);

      expect(() =>
        executePowerSplitAttack(
          createStartedEncounter(),
          request(overrides),
          roller,
        ),
      ).toThrow(message);
      expect(roller).not.toHaveBeenCalled();
    },
  );
});

it("applies the purchased critical range to every target and never turns a miss into a critical", () => {
  const configured = request({ criticalThreatMinimum: 19, targets: [{ ...target("villain-1"), rank: 2 }, { ...target("villain-2", 25), rank: 3 }] });
  const results = executePowerSplitAttack(createStartedEncounter(), configured, () => 19);
  expect(results.attacks.map(({ criticalHit }) => criticalHit)).toEqual([true, false]);
  expect(results.attacks[1].resolution.outcome).toBe("miss");
  const reversed = executePowerSplitAttack(createStartedEncounter(), { ...configured, targets: [...configured.targets].reverse() }, () => 19);
  expect(reversed.attacks.map(({ criticalHit }) => criticalHit)).toEqual([false, true]);
});
