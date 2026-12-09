import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { ModifierInstance, Power } from "../../powers";
import {
  executeHomingMultiTargetPowerAttack,
  executePowerMultiattack,
  type PowerHomingMultiTargetAttackRequest,
  type PowerMultiattackUseRequest,
} from "./execute-power-attack-multiattack";

const power: Power = {
  id: "multiattack-power-1",
  name: "Rajada múltipla",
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
  modifiers: [
    {
      id: "multiattack-1",
      modifierId: "multiataque",
      modifier: {
        id: "multiataque",
        name: "Multiataque",
        type: "extra",
        costPerRank: 1,
        description: "Atinge múltiplos alvos.",
      },
    } satisfies ModifierInstance,
  ],
};

const homingPower: Power = {
  ...power,
  id: "multiattack-homing-power-1",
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
  overrides: Partial<PowerMultiattackUseRequest> = {},
): PowerMultiattackUseRequest {
  return {
    power,
    actorId: "hero-1",
    rule: { effectId: "dano", actionType: "standard" },
    modifiers: [],
    targets: [target("villain-1"), target("villain-2")],
    ...overrides,
  };
}

function advanceToHeroTurn(
  encounter: ReturnType<typeof createStartedEncounter>,
) {
  let current = encounter;
  for (let index = 0; index < 3; index += 1) {
    current = applyEncounterEvent(current, { type: "advance-turn" }).state;
  }
  return current;
}

const invalidCases: Array<
  [string, Partial<PowerMultiattackUseRequest>, string]
> = [
  [
    "missing Multiattack",
    { power: { ...power, modifiers: [] } },
    "multiattack",
  ],
  ["one target", { targets: [target("villain-1")] }, "at least two targets"],
  [
    "duplicate targets",
    { targets: [target("villain-1"), target("villain-1")] },
    "target ids must be unique",
  ],
  [
    "non-standard action",
    { rule: { effectId: "dano", actionType: "free" } },
    "requires standard action",
  ],
];

describe("executePowerMultiattack", () => {
  it("rolls once per target with the total-target penalty and one action", () => {
    const encounter = createStartedEncounter();
    const roller = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(15);

    const result = executePowerMultiattack(encounter, request(), roller);

    expect(result.attacks).toHaveLength(2);
    expect(result.attacks[0].resolution.outcome).toBe("miss");
    expect(result.attacks[1].resolution.outcome).toBe("hit");
    expect(
      result.attacks.map((attack) => attack.resolution.request.modifiers),
    ).toEqual([
      [{ label: "Multiattack", value: -2 }],
      [{ label: "Multiattack", value: -2 }],
    ]);
    expect(roller).toHaveBeenCalledTimes(2);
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

  it("applies target-specific modifiers before the shared target-count penalty", () => {
    const targets = [
      Object.assign(target("villain-1", 50), {
        modifiers: [{ label: "DES enfraquecida", value: -2 }],
      }),
      Object.assign(target("villain-2", 50), {
        modifiers: [{ label: "Aid", value: 1 }],
      }),
    ];

    const result = executePowerMultiattack(
      createStartedEncounter(),
      request({
        modifiers: [{ label: "Destreza", value: 4 }],
        targets,
      }),
      vi.fn().mockReturnValue(10),
    );

    expect(
      result.attacks.map((attack) => attack.resolution.check.total),
    ).toEqual([10, 13]);
    expect(
      result.attacks.map((attack) => attack.resolution.request.modifiers),
    ).toEqual([
      [
        { label: "Destreza", value: 4 },
        { label: "DES enfraquecida", value: -2 },
        { label: "Multiattack", value: -2 },
      ],
      [
        { label: "Destreza", value: 4 },
        { label: "Aid", value: 1 },
        { label: "Multiattack", value: -2 },
      ],
    ]);
  });

  it("keeps rolling later targets after an earlier target misses", () => {
    const result = executePowerMultiattack(
      createStartedEncounter(),
      request(),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(20),
    );

    expect(result.attacks.map((attack) => attack.resolution.outcome)).toEqual([
      "miss",
      "hit",
    ]);
  });

  it("preserves action nature on every target resolution", () => {
    const result = executePowerMultiattack(
      createStartedEncounter(),
      request({ actionNature: "mental" }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(15),
    );

    expect(result.action).toMatchObject({ actionNature: "mental" });
  });

  it("preserves the Fighting check trait on every target resolution", () => {
    const result = executePowerMultiattack(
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

  it.each(invalidCases)(
    "rejects %s before rolling",
    (_label, overrides, message) => {
      const roller = vi.fn(() => 15);

      expect(() =>
        executePowerMultiattack(
          createStartedEncounter(),
          request(overrides),
          roller,
        ),
      ).toThrow(message);
      expect(roller).not.toHaveBeenCalled();
    },
  );

  it("rejects an invalid target defense before consuming the action", () => {
    const encounter = createStartedEncounter();
    const before = structuredClone(encounter);
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerMultiattack(
        encounter,
        request({
          targets: [
            target("villain-1"),
            {
              targetId: "villain-2",
              targetDefense: {
                label: "Esquiva",
                value: 10,
                kind: "ataque" as never,
              } as never,
            },
          ],
        }),
        roller,
      ),
    ).toThrow("attack target must be a defense");
    expect(roller).not.toHaveBeenCalled();
    expect(encounter).toEqual(before);
  });

  it("rejects an empty target id before rolling", () => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerMultiattack(
        createStartedEncounter(),
        request({ targets: [target(""), target("villain-2")] }),
        roller,
      ),
    ).toThrow("multiattack target id must not be empty");
    expect(roller).not.toHaveBeenCalled();
  });

  it("publishes one bounded Homing queue for each missed target", () => {
    const result = executePowerMultiattack(
      createStartedEncounter(),
      request({ power: homingPower }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(20),
    );

    expect(result.homing).toMatchObject({
      attemptsRemaining: 2,
      nextTurnKey: "2:hero-1",
    });
    expect(result.homing?.uses).toHaveLength(1);
    expect(result.homing?.uses[0]).toMatchObject({
      use: { targetId: "villain-1" },
      effectRank: 5,
    });
  });

  it("retries one selected target per turn and removes a target after a hit", () => {
    const initial = executePowerMultiattack(
      createStartedEncounter(),
      request({ power: homingPower }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );
    const pending = initial.homing as PowerHomingMultiTargetAttackRequest;
    const heroTurn = advanceToHeroTurn(initial.encounter);

    const retry = executeHomingMultiTargetPowerAttack(
      heroTurn,
      pending,
      "villain-2",
      () => 20,
    );

    expect(retry.attack.execution.resolution.outcome).toBe("hit");
    expect(retry.attack.execution.action).toMatchObject({
      actionType: "free",
      participantId: "hero-1",
    });
    expect(retry.attack.homing).toBeUndefined();
    expect(retry.homing).toMatchObject({
      attemptsRemaining: 1,
      nextTurnKey: "3:hero-1",
    });
    expect(retry.homing?.uses.map(({ use }) => use.targetId)).toEqual([
      "villain-1",
    ]);
    expect(retry.encounter.actionsByParticipant["hero-1"].free).toBe(1);
    expect(() =>
      executeHomingMultiTargetPowerAttack(
        retry.encounter,
        retry.homing as PowerHomingMultiTargetAttackRequest,
        "villain-1",
        () => 20,
      ),
    ).toThrow("homing retry turn key does not match encounter turn");
  });

  it("keeps a selected target after an ordinary miss and spends one attempt", () => {
    const initial = executePowerMultiattack(
      createStartedEncounter(),
      request({ power: homingPower }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(20),
    );
    const retry = executeHomingMultiTargetPowerAttack(
      advanceToHeroTurn(initial.encounter),
      initial.homing as PowerHomingMultiTargetAttackRequest,
      "villain-1",
      () => 1,
    );

    expect(retry.attack.execution.resolution.outcome).toBe("miss");
    expect(retry.homing).toMatchObject({ attemptsRemaining: 1 });
    expect(retry.homing?.uses.map(({ use }) => use.targetId)).toEqual([
      "villain-1",
    ]);
  });
});

it("applies the purchased critical range to every target and never turns a miss into a critical", () => {
  const configured = request({ criticalThreatMinimum: 19, targets: [target("villain-1"), target("villain-2",25)] });
  const results = executePowerMultiattack(createStartedEncounter(), configured, () => 19);
  expect(results.attacks.map(({ criticalHit }) => criticalHit)).toEqual([true, false]);
  expect(results.attacks[1].resolution.outcome).toBe("miss");
  const reversed = executePowerMultiattack(createStartedEncounter(), { ...configured, targets: [...configured.targets].reverse() }, () => 19);
  expect(reversed.attacks.map(({ criticalHit }) => criticalHit)).toEqual([false, true]);
});
