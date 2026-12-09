import { setEncounterSecondChanceApproval } from "@/modules/encounter-state/domain/second-chance-approvals";
import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type AbilityId,
} from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import {
  executePowerSplitWithWeaken,
  executePowerSplitWithWeakenOutcome,
  type PowerSplitWeakenRequest,
} from "./execute-power-attack-split-weaken";
import {
  executeHomingMultiTargetPowerAttackWithWeaken,
  type PowerHomingMultiTargetWeakenRequest,
} from "./execute-power-attack-homing-multi-target-weaken";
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

const homingPower: Power = {
  ...power,
  id: "split-homing-weaken-power-1",
  name: "Dreno dividido teleguiado",
  effects: [{ ...effect, range: "distancia" }],
  modifiers: [
    splitModifier,
    {
      id: "homing-1",
      modifierId: "teleguiado",
      modifier: {
        id: "teleguiado",
        name: "Teleguiado",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        description: "Tenta novamente no turno seguinte.",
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
        description: "Tenta novamente no turno seguinte.",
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

function target(targetId: string, rank: number, defenseValue = 10) {
  return {
    targetId,
    targetDefense: {
      label: "Esquiva",
      value: defenseValue,
      kind: "defesa" as const,
    },
    rank,
    traitId: "forca",
    resistanceModifiers: [],
  };
}

const targetCharacter = {
  attributes: [
    { id: "VIG", value: 3 },
    { id: "PRO", value: 2 },
    { id: "INT", value: 1 },
    { id: "PRE", value: 1 },
  ],
  defenses: {
    aparar: 2,
    esquiva: 1,
    fortitude: 2,
    resistencia: 3,
    vontade: 2,
  },
};

function sessionWithAbsentAbilities(
  participants: Readonly<Record<string, readonly AbilityId[]>>,
) {
  let session = createSessionState();
  for (const [participantId, absentAbilities] of Object.entries(participants)) {
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId,
      kind: "character",
      absentAbilities,
    }).state;
  }
  return session;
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
  it("isolates Absent Ability automatic failure at the allocated rank", () => {
    const rollD20 = vi
      .fn<() => number>()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1);

    const result = executePowerSplitWithWeakenOutcome(
      createStartedEncounter(),
      sessionWithAbsentAbilities({
        "villain-1": ["VIG"],
        "villain-2": [],
      }),
      request({
        targets: [
          { ...target("villain-1", 2), targetCharacter },
          { ...target("villain-2", 3), targetCharacter },
        ],
      }),
      rollD20,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      const [automatic, resolved] = result.use.attacks;
      expect(automatic.kind).toBe("automatic-failure");
      if (automatic.kind === "automatic-failure") {
        expect(automatic.rank).toBe(2);
        expect(automatic.absentAbilities).toEqual(["VIG"]);
        expect(automatic.resistance).toBeNull();
        expect(automatic.lostPoints).toBe(0);
      }
      expect(resolved.kind).toBe("resolved");
      if (resolved.kind === "resolved") {
        expect(resolved.rank).toBe(3);
        expect(resolved.resistance?.request.difficulty.value).toBe(13);
        expect(resolved.lostPoints).toBeGreaterThan(0);
      }
    }
    expect(rollD20).toHaveBeenCalledTimes(2);
  });

  it("uses each target rank for resistance and point loss", () => {
    const roller = vi
      .fn()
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
    expect(roller).toHaveBeenCalledTimes(3);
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
    expect(maintenance.weakenedTrait?.maximum).toBe(2);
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
    const roller = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(20);

    const result = executePowerSplitWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        targets: [target("villain-1", 2, 15), target("villain-2", 3)],
      }),
      roller,
    );

    expect(result.attacks[0].attack.resolution.outcome).toBe("miss");
    expect(result.attacks[0].resistance).toBeNull();
    expect(result.attacks[0].weakenedTrait).toBeNull();
    expect(result.attacks[1].attack.resolution.outcome).toBe("hit");
    expect(result.attacks[1].resistance).not.toBeNull();
    expect(roller).toHaveBeenCalledTimes(2);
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
    const roller = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(20);
    const result = executePowerSplitWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({
        targets: [target("villain-1", 2, 15), target("villain-2", 3)],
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
        targets: [target("villain-1", 2, 15), target("villain-2", 3)],
        power: { ...power, modifiers: [splitModifier, concentrationModifier] },
      }),
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(20),
    );

    expect(result.attacks[0].status).toBe("miss");
    expect(result.attacks[1].status).toBe("resisted");
    expect(result.concentrationWeakens).toEqual([]);
  });

  it("publishes Homing entries with the allocated Split rank after misses", () => {
    const result = executePowerSplitWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({ power: homingPower }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    expect(result.attacks.map((entry) => entry.status)).toEqual([
      "miss",
      "miss",
    ]);
    expect(result.homing).toMatchObject({
      attemptsRemaining: 2,
      nextTurnKey: "2:hero-1",
    });
    expect(result.homing?.uses).toEqual([
      expect.objectContaining({
        effectRank: 2,
        use: expect.objectContaining({
          traitId: "forca",
          use: expect.objectContaining({ targetId: "villain-1" }),
        }),
      }),
      expect.objectContaining({
        effectRank: 3,
        use: expect.objectContaining({
          traitId: "forca",
          use: expect.objectContaining({ targetId: "villain-2" }),
        }),
      }),
    ]);
  });

  it("retries Split Weaken at the selected reduced rank", () => {
    const initial = executePowerSplitWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({ power: homingPower }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    const retry = executeHomingMultiTargetPowerAttackWithWeaken(
      advanceToNextHeroTurn(initial.encounter),
      initial.session,
      initial.homing as PowerHomingMultiTargetWeakenRequest,
      "villain-2",
      vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1),
    );

    expect(retry.attack.status).toBe("weakened");
    expect(retry.attack.resistance?.request.difficulty).toEqual({
      label: "CD de Enfraquecer",
      value: 13,
      kind: "cd",
    });
    expect(retry.attack.weakenedTrait).toMatchObject({
      participantId: "villain-2",
      maximum: 3,
      points: 3,
    });
    expect(retry.attack.attack.execution.action).toMatchObject({
      actionType: "free",
      participantId: "hero-1",
    });
    expect(retry.homing?.uses.map(({ use }) => use.use.targetId)).toEqual([
      "villain-1",
    ]);
  });

  it("keeps a selected Split target after an ordinary miss", () => {
    const initial = executePowerSplitWithWeaken(
      createStartedEncounter(),
      createSessionState(),
      request({ power: homingPower }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    const retry = executeHomingMultiTargetPowerAttackWithWeaken(
      advanceToNextHeroTurn(initial.encounter),
      initial.session,
      initial.homing as PowerHomingMultiTargetWeakenRequest,
      "villain-1",
      () => 1,
    );

    expect(retry.attack.status).toBe("miss");
    expect(retry.homing).toMatchObject({ attemptsRemaining: 1 });
    expect(retry.homing?.uses.map(({ use }) => use.use.targetId)).toEqual([
      "villain-1",
      "villain-2",
    ]);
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

it.each([true, false])("Split retries only the matching defender, not the other target: %s", (matches) => {
  const initial = createStartedEncounter();
  const id = "villain-1";
  const focus = { kind: "effect", effectId: "enfraquecer", descriptor: "shadow" } as const;
  const sheet = { ...targetCharacter, id: "linked-sheet", userId: id, advantages: [{
    id: "sc", advantageId: "segunda_chance", ranks: 1, secondChanceFocuses: [focus],
  }] };
  const board = { ...initial, participants: { ...initial.participants, [id]: {
    ...initial.participants[id], characterId: sheet.id,
  } } };
  const approved = setEncounterSecondChanceApproval(board, id, sheet, focus, true);
  const dice = [16, 1, ...(matches ? [20] : []), 1];
  const roll = vi.fn(() => {
    const die = dice.shift();
    if (die === undefined) throw Error("Unexpected roll");
    return die;
  });
  const result = executePowerSplitWithWeakenOutcome(
    approved, sessionWithAbsentAbilities({ [id]: [], "villain-2": [] }),
    request({ power: { ...power, descriptors: [matches ? "shadow" : "wind"] },
      targets: [{ ...target(id, 2), targetCharacter: sheet }, { ...target("villain-2", 3), targetCharacter }],
    }), roll,
  );
  expect(result.kind).toBe("resolved");
  if (result.kind !== "resolved") throw Error("Expected resolved Weaken");
  expect(result.use.attacks.map(({ resistance }) => resistance?.outcome))
    .toEqual([matches ? "resisted" : "failed", "failed"]);
  expect(roll).toHaveBeenCalledTimes(matches ? 4 : 3);
});
