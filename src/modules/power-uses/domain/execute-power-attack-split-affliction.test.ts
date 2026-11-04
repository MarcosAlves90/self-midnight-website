import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type AbilityId,
  type SessionState,
} from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import {
  executePowerSplitWithAffliction,
  executePowerSplitWithAfflictionOutcome,
  type PowerSplitAfflictionRequest,
} from "./execute-power-attack-split-affliction";
import {
  executeHomingSplitAffliction,
  type PowerHomingSplitAfflictionRequest,
} from "./execute-power-attack-homing-split-affliction";
import {
  executePowerAfflictionConcentrationMaintenance,
  type PowerConcentrationAffliction,
} from "./execute-concentration-power-affliction";

const effect: Effect = {
  id: "aflicao",
  name: "Aflição",
  baseCost: 1,
  description: "Condição",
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
    description: "Aumenta a condição com manutenção.",
  },
};

const concentrationModifier: ModifierInstance = {
  id: "concentration-1",
  modifierId: "concentracao",
  modifier: {
    id: "concentracao",
    name: "Concentração",
    type: "extra",
    costPerRank: 1,
    description: "Exige manutenção.",
  },
};

const concentrationAfflictionModifier: ModifierInstance = {
  id: "concentration-affliction-1",
  modifierId: "concentracao-aflicao",
  modifier: {
    id: "concentracao-aflicao",
    name: "Concentração",
    type: "extra",
    costPerRank: 1,
    appliesTo: ["aflicao"],
    description: "Mantém cada Aflição com uma ação padrão.",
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
  id: "split-affliction-power-1",
  name: "Laço dividido",
  effects: [effect],
  rank: 5,
  descriptors: [],
  modifiers: [splitModifier],
  effectOptions: {
    aflicao: {
      aflicaoResistencia: "vontade",
      aflicaoGrau1: "tonto",
      aflicaoGrau2: "atordoado",
      aflicaoGrau3: "incapacitado",
    },
  },
};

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

const homingPower: Power = {
  ...power,
  id: "split-homing-affliction-power",
  name: "Laço dividido teleguiado",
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
        description: "Tenta novamente no próximo turno.",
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
        description: "Tenta novamente no próximo turno.",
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
    resistanceModifiers: [],
    conditionInstanceIdPrefix: `${targetId}:split`,
  };
}

function request(
  overrides: Partial<PowerSplitAfflictionRequest> = {},
): PowerSplitAfflictionRequest {
  return {
    power,
    actorId: "hero-1",
    rule: { effectId: "aflicao", actionType: "standard" },
    modifiers: [],
    targets: [target("villain-1", 2), target("villain-2", 3)],
    ...overrides,
  };
}

function sessionWithAbsentAbilities(
  absentAbilitiesByParticipant: Readonly<Record<string, readonly AbilityId[]>>,
): SessionState {
  let session = createSessionState();
  for (const [participantId, absentAbilities] of Object.entries(
    absentAbilitiesByParticipant,
  )) {
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId,
      kind: "character",
      absentAbilities,
    }).state;
  }
  return session;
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

describe("executePowerSplitWithAffliction", () => {
  it("isolates automatic failure to one target while another resolves normally", () => {
    const rollD20 = vi
      .fn<() => number>()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(1);

    const result = executePowerSplitWithAfflictionOutcome(
      createStartedEncounter(),
      sessionWithAbsentAbilities({ "villain-1": ["PRO"], "villain-2": [] }),
      request({
        targets: [
          { ...request().targets[0], targetCharacter },
          { ...request().targets[1], targetCharacter },
        ],
      }),
      rollD20,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      const [automatic, resolved] = result.use.attacks;
      expect(automatic.kind).toBe("automatic-failure");
      if (automatic.kind === "automatic-failure") {
        expect(automatic.absentAbilities).toEqual(["PRO"]);
        expect(automatic.resistance).toBeNull();
        expect(automatic.application).toBeNull();
        expect(automatic.consequence).toBe("not-applied");
      }
      expect(resolved.kind).toBe("resolved");
      if (resolved.kind === "resolved") {
        expect(resolved.resistance).not.toBeNull();
        expect(resolved.application).not.toBeNull();
      }
      expect(result.use.session.participants["villain-1"].conditions).toEqual(
        [],
      );
      expect(
        result.use.session.participants["villain-2"].conditions,
      ).not.toEqual([]);
      expect(result.use.action.type).toBe("spend-action");
    }
    expect(rollD20).toHaveBeenCalledTimes(2);
  });

  it("keeps a miss target independent from automatic and resolved targets", () => {
    const rollD20 = vi
      .fn<() => number>()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(1);

    const result = executePowerSplitWithAfflictionOutcome(
      createStartedEncounter(),
      sessionWithAbsentAbilities({ "villain-1": ["PRO"], "villain-2": [] }),
      request({
        targets: [
          { ...target("villain-1", 2, 20), targetCharacter },
          { ...target("villain-2", 3), targetCharacter },
        ],
      }),
      rollD20,
    );

    expect(result.kind).toBe("resolved");
    if (result.kind === "resolved") {
      const [miss, resolved] = result.use.attacks;
      expect(miss.kind).toBe("resolved");
      if (miss.kind === "resolved") {
        expect(miss.attack.resolution.outcome).toBe("miss");
        expect(miss.resistance).toBeNull();
        expect(miss.application).toBeNull();
      }
      expect(resolved.kind).toBe("resolved");
      if (resolved.kind === "resolved") {
        expect(resolved.application).not.toBeNull();
      }
    }
    expect(rollD20).toHaveBeenCalledTimes(2);
  });

  it("uses each target rank for Affliction resistance", () => {
    const roller = vi
      .fn()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(7)
      .mockReturnValueOnce(20);

    const result = executePowerSplitWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request(),
      roller,
    );

    expect(result.attacks.map((attack) => attack.rank)).toEqual([2, 3]);
    expect(
      result.attacks.map((attack) => attack.resistance?.request.difficulty),
    ).toEqual([
      { label: "CD", value: 12, kind: "cd" },
      { label: "CD", value: 13, kind: "cd" },
    ]);
    expect(result.attacks[0].application?.stage?.condition.conditionId).toBe(
      "atordoado",
    );
    expect(result.attacks[1].application?.stage).toBeNull();
    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    expect(roller).toHaveBeenCalledTimes(3);
  });

  it("keeps a miss free of resistance while later targets continue", () => {
    const roller = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(20);

    const result = executePowerSplitWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request({
        targets: [target("villain-1", 2, 15), target("villain-2", 3)],
      }),
      roller,
    );

    expect(result.attacks[0].attack.resolution.outcome).toBe("miss");
    expect(result.attacks[0].resistance).toBeNull();
    expect(result.attacks[0].application).toBeNull();
    expect(result.attacks[1].attack.resolution.outcome).toBe("hit");
    expect(result.attacks[1].resistance).not.toBeNull();
    expect(roller).toHaveBeenCalledTimes(2);
  });

  it("emits one reduced-rank Secondary Effect schedule per hit", () => {
    const roller = vi.fn(() => 20);
    const result = executePowerSplitWithAffliction(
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
    expect(result.secondaryAfflictions).toHaveLength(2);
  });

  it("does not schedule a Secondary Effect for a miss", () => {
    const roller = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(20);
    const result = executePowerSplitWithAffliction(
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

  it("emits one reduced-rank Progressive Affliction schedule per failed target", () => {
    const roller = vi
      .fn()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(7)
      .mockReturnValueOnce(7);

    const result = executePowerSplitWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: {
          ...power,
          modifiers: [splitModifier, progressiveModifier],
        },
      }),
      roller,
    );

    expect(result.progressiveAfflictionSchedules).toHaveLength(2);
    expect(
      result.progressiveAfflictionSchedules.map(
        (schedule) => schedule.dueTurnKey,
      ),
    ).toEqual(["2:villain-1", "2:villain-2"]);
    expect(
      result.progressiveAfflictionSchedules.map(
        (schedule) => schedule.request.power.rank,
      ),
    ).toEqual([2, 3]);
    expect(
      result.attacks.map((attack) => attack.progressiveAfflictionSchedule),
    ).toEqual(result.progressiveAfflictionSchedules);
  });

  it("emits Concentration tokens with the reduced Split rank", () => {
    const result = executePowerSplitWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: {
          ...power,
          modifiers: [splitModifier, concentrationAfflictionModifier],
        },
      }),
      vi
        .fn()
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(7)
        .mockReturnValueOnce(7),
    );

    expect(result.concentrationAfflictions).toHaveLength(2);
    expect(
      result.concentrationAfflictions.map(
        (concentration) => concentration.effectRank,
      ),
    ).toEqual([2, 3]);
    expect(
      result.attacks.map((target) => target.concentration?.effectRank),
    ).toEqual([2, 3]);
  });

  it("uses the reduced rank from a Split token during unitary maintenance", () => {
    const initial = executePowerSplitWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: {
          ...power,
          modifiers: [splitModifier, concentrationAfflictionModifier],
        },
      }),
      vi
        .fn()
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(7)
        .mockReturnValueOnce(7),
    );
    const result = executePowerAfflictionConcentrationMaintenance(
      advanceToNextHeroTurn(initial.encounter),
      initial.session,
      initial.concentrationAfflictions[0] as PowerConcentrationAffliction,
      () => 11,
    );

    expect(result.resistance.request.difficulty).toEqual({
      label: "CD",
      value: 12,
      kind: "cd",
    });
    expect(result.status).toBe("maintained");
    expect(result.concentration?.lastMaintainedTurnKey).toBe("2:hero-1");
  });

  it("does not emit a Concentration token for a miss or resisted target", () => {
    const result = executePowerSplitWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request({
        targets: [target("villain-1", 2, 15), target("villain-2", 3)],
        power: {
          ...power,
          modifiers: [splitModifier, concentrationAfflictionModifier],
        },
      }),
      vi
        .fn()
        .mockReturnValueOnce(10)
        .mockReturnValueOnce(20),
    );

    expect(result.concentrationAfflictions).toEqual([]);
    expect(result.attacks.map((target) => target.concentration)).toEqual([
      undefined,
      undefined,
    ]);
  });

  it("does not schedule a miss or a resisted target", () => {
    const result = executePowerSplitWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request({
        targets: [target("villain-1", 2, 15), target("villain-2", 3)],
        power: {
          ...power,
          modifiers: [splitModifier, progressiveModifier],
        },
      }),
      vi
        .fn()
        .mockReturnValueOnce(10)
        .mockReturnValueOnce(20),
    );

    expect(result.progressiveAfflictionSchedules).toEqual([]);
    expect(
      result.attacks.map((attack) => attack.progressiveAfflictionSchedule),
    ).toEqual([undefined, undefined]);
  });

  it("publishes a specialized Homing queue with the reduced Split ranks", () => {
    const result = executePowerSplitWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request({ power: homingPower }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    expect(
      result.attacks.map((entry) => entry.attack.resolution.outcome),
    ).toEqual(["miss", "miss"]);
    expect(result.homing).toMatchObject({
      attemptsRemaining: 2,
      nextTurnKey: "2:hero-1",
    });
    expect(result.homing?.uses.map(({ use }) => use.use.targetId)).toEqual([
      "villain-1",
      "villain-2",
    ]);
    expect(result.homing?.uses.map(({ effectRank }) => effectRank)).toEqual([
      2, 3,
    ]);
  });

  it("preserves action context in the specialized Homing queue", () => {
    const result = executePowerSplitWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request({
        power: homingPower,
        actionNature: "mental",
        checkTrait: "fighting",
      }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    expect(result.homing?.uses[0].use.use).toMatchObject({
      actionNature: "mental",
      checkTrait: "fighting",
    });
  });

  it("retries a selected target at its Split rank", () => {
    const initial = executePowerSplitWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request({ power: homingPower }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    const retry = executeHomingSplitAffliction(
      advanceToNextHeroTurn(initial.encounter),
      initial.session,
      initial.homing as PowerHomingSplitAfflictionRequest,
      "villain-2",
      vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(10),
    );

    expect(retry.attack.attack.execution.action).toMatchObject({
      type: "spend-action",
      actionType: "free",
    });
    expect(retry.attack.resistance?.request.difficulty.value).toBe(13);
    expect(retry.attack.application?.stage?.condition.conditionId).toBe(
      "tonto",
    );
    expect(retry.homing).toMatchObject({
      attemptsRemaining: 1,
      nextTurnKey: "3:hero-1",
    });
    expect(retry.homing?.uses.map(({ use }) => use.use.targetId)).toEqual([
      "villain-1",
    ]);
    expect(retry.homing?.uses.map(({ effectRank }) => effectRank)).toEqual([2]);
  });

  it("keeps a selected target after an ordinary miss and consumes one attempt", () => {
    const initial = executePowerSplitWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request({ power: homingPower }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    const retry = executeHomingSplitAffliction(
      advanceToNextHeroTurn(initial.encounter),
      initial.session,
      initial.homing as PowerHomingSplitAfflictionRequest,
      "villain-1",
      () => 1,
    );

    expect(retry.attack.attack.execution.resolution.outcome).toBe("miss");
    expect(retry.attack.resistance).toBeNull();
    expect(retry.attack.application).toBeNull();
    expect(retry.homing).toMatchObject({ attemptsRemaining: 1 });
    expect(retry.homing?.uses.map(({ use }) => use.use.targetId)).toEqual([
      "villain-1",
      "villain-2",
    ]);
  });

  it.each([
    ["Concentration", concentrationModifier, "does not support concentration"],
  ] as Array<[string, ModifierInstance, string]>)(
    "rejects %s before rolling",
    (_label, modifier, message) => {
      const roller = vi.fn(() => 20);

      expect(() =>
        executePowerSplitWithAffliction(
          createStartedEncounter(),
          createSessionState(),
          request({
            power: { ...power, modifiers: [splitModifier, modifier] },
          }),
          roller,
        ),
      ).toThrow(message);
      expect(roller).not.toHaveBeenCalled();
    },
  );
});
