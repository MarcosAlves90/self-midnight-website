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
  executePowerMultiattackWithAffliction,
  executePowerMultiattackWithAfflictionOutcome,
  type PowerMultiattackAfflictionRequest,
} from "./execute-power-attack-multiattack-affliction";
import {
  executeHomingMultiTargetPowerAttackWithAffliction,
  executeHomingMultiTargetPowerAttackWithAfflictionOutcome,
  type PowerHomingMultiTargetAfflictionRequest,
} from "./execute-power-attack-homing-multi-target-affliction";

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

const power: Power = {
  id: "power-1",
  name: "Laço mental em leque",
  effects: [effect],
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
    },
  ],
  effectOptions: {
    aflicao: {
      aflicaoResistencia: "vontade",
      aflicaoGrau1: "tonto",
      aflicaoGrau2: "atordoado",
      aflicaoGrau3: "incapacitado",
    },
  },
};

const secondaryPower: Power = {
  ...power,
  id: "secondary-affliction-multiattack-power",
  modifiers: [
    ...power.modifiers,
    {
      id: "secondary-effect-1",
      modifierId: "efeito-secundario",
      modifier: {
        id: "efeito-secundario",
        name: "Efeito Secundário",
        type: "extra",
        costPerRank: 1,
        description: "Repete o efeito no turno seguinte.",
      },
    } satisfies ModifierInstance,
  ],
};

const concentrationAfflictionPower: Power = {
  ...power,
  id: "concentration-affliction-multiattack-power",
  modifiers: [
    ...power.modifiers,
    {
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
    } satisfies ModifierInstance,
  ],
};

const homingAfflictionPower: Power = {
  ...power,
  id: "homing-affliction-multiattack-power",
  name: "Laço mental teleguiado",
  effects: [{ ...effect, range: "distancia" }],
  modifiers: [
    ...power.modifiers,
    {
      id: "homing-affliction-1",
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
      id: "homing-affliction-2",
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
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "villain-1", label: "Vilão 1", initiative: 5 },
  }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "villain-2", label: "Vilão 2", initiative: 4 },
  }).state;
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function sessionForTargets(): SessionState {
  const participant = {
    conditions: [],
    damage: 0,
    fatigue: 0,
    heroPoints: 1,
    extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
    temporaryModifiers: [],
  };
  return {
    participants: {
      "villain-1": participant,
      "villain-2": participant,
    },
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

function request(
  overrides: Partial<PowerMultiattackAfflictionRequest> = {},
): PowerMultiattackAfflictionRequest {
  return {
    power,
    actorId: "hero-1",
    rule: { effectId: "aflicao", actionType: "standard" },
    modifiers: [],
    targets: [
      {
        targetId: "villain-1",
        targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
        resistanceModifiers: [],
        conditionInstanceIdPrefix: "multi-1",
      },
      {
        targetId: "villain-2",
        targetDefense: { label: "Esquiva", value: 10, kind: "defesa" },
        resistanceModifiers: [],
        conditionInstanceIdPrefix: "multi-2",
      },
    ],
    ...overrides,
  };
}

function powerWithModifier(modifierId: "progressiva" | "concentracao"): Power {
  return {
    ...power,
    modifiers: [
      ...power.modifiers,
      {
        id: `${modifierId}-1`,
        modifierId,
        modifier: {
          id: modifierId,
          name: modifierId,
          type: "extra",
          costPerRank: 1,
          description: "Modificador de teste",
        },
      },
    ],
  };
}

describe("executePowerMultiattackWithAffliction", () => {
  it("isolates automatic failure to one target while another resolves normally", () => {
    const rollD20 = vi
      .fn<() => number>()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(10);

    const result = executePowerMultiattackWithAfflictionOutcome(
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
    expect(rollD20).toHaveBeenCalledTimes(3);
  });

  it("keeps a miss target independent from automatic and resolved targets", () => {
    const rollD20 = vi
      .fn<() => number>()
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(10);

    const result = executePowerMultiattackWithAfflictionOutcome(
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
    expect(rollD20).toHaveBeenCalledTimes(3);
  });

  it("resolves one resistance per hit while consuming one standard action", () => {
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(10);

    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      request(),
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(4);
    expect(
      result.attacks.map((target) => target.attack.resolution.outcome),
    ).toEqual(["hit", "hit"]);
    expect(
      result.attacks.map((target) => target.resistance?.request.save),
    ).toEqual(["vontade", "vontade"]);
    expect(result.session.participants["villain-1"].conditions).toEqual([
      expect.objectContaining({ id: "multi-1:degree-2" }),
    ]);
    expect(result.session.participants["villain-2"].conditions).toEqual([
      expect.objectContaining({ id: "multi-2:degree-2" }),
    ]);
    expect(result.action.type).toBe("spend-action");
  });

  it("emits one full-rank Affliction Secondary Effect schedule per hit", () => {
    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      request({ power: secondaryPower }),
      vi
        .fn()
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(10)
        .mockReturnValueOnce(10),
    );

    expect(
      result.attacks.map((target) => target.secondaryEffect?.save),
    ).toEqual(["vontade", "vontade"]);
    expect(
      result.secondaryAfflictions.map((secondary) => secondary.initialTurnKey),
    ).toEqual(["1:hero-1", "1:hero-1"]);
    expect(
      result.secondaryAfflictions.map(
        (secondary) => secondary.stages[0].condition.id,
      ),
    ).toEqual(["multi-1:degree-1", "multi-2:degree-1"]);
    expect(result.secondaryAfflictions).toHaveLength(2);
    expect(
      result.secondaryEffectSchedules.map((schedule) => schedule.dueTurnKey),
    ).toEqual(["2:hero-1", "2:hero-1"]);
  });

  it("keeps a miss independent from the hit and its resistance", () => {
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(10);

    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      request({ power: secondaryPower }),
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(3);
    expect(result.attacks[0].attack.resolution.outcome).toBe("miss");
    expect(result.attacks[0].resistance).toBeNull();
    expect(result.attacks[1].attack.resolution.outcome).toBe("hit");
    expect(result.attacks[1].resistance?.outcome).toBe("failed");
    expect(result.session.participants["villain-1"].conditions).toEqual([]);
    expect(result.session.participants["villain-2"].conditions).toEqual([
      expect.objectContaining({ id: "multi-2:degree-2" }),
    ]);
    expect(result.attacks[0].secondaryEffect).toBeUndefined();
    expect(result.secondaryAfflictions).toHaveLength(1);
    expect(result.secondaryAfflictions[0].use.targetId).toBe("villain-2");
  });

  it("does not mutate the session input while chaining target events", () => {
    const session = sessionForTargets();
    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      session,
      request(),
      () => 12,
    );

    expect(session).toEqual(sessionForTargets());
    expect(result.session).not.toBe(session);
    expect(result.events.length).toBeGreaterThan(0);
  });

  it("allows the empty base session when every target misses", () => {
    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      createSessionState(),
      request(),
      () => 1,
    );

    expect(result.attacks.every((target) => target.resistance === null)).toBe(
      true,
    );
  });

  it("rejects malformed target data before rolling or consuming an action", () => {
    const rollD20 = vi.fn(() => 12);
    const baseRequest = request();

    expect(() =>
      executePowerMultiattackWithAffliction(
        createStartedEncounter(),
        sessionForTargets(),
        {
          ...baseRequest,
          targets: [
            { ...baseRequest.targets[0], conditionInstanceIdPrefix: "" },
            baseRequest.targets[1],
          ],
        },
        rollD20,
      ),
    ).toThrow(
      "multiattack affliction condition instance id prefix must not be empty",
    );
    expect(rollD20).not.toHaveBeenCalled();

    expect(() =>
      executePowerMultiattackWithAffliction(
        createStartedEncounter(),
        sessionForTargets(),
        {
          ...baseRequest,
          targets: [
            {
              ...baseRequest.targets[0],
              resistanceModifiers: undefined,
            },
            baseRequest.targets[1],
          ],
        } as unknown as PowerMultiattackAfflictionRequest,
        rollD20,
      ),
    ).toThrow("multiattack affliction resistance modifiers must be a list");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects duplicate or insufficient targets before rolling", () => {
    const rollD20 = vi.fn(() => 12);
    const baseRequest = request();

    expect(() =>
      executePowerMultiattackWithAffliction(
        createStartedEncounter(),
        sessionForTargets(),
        {
          ...baseRequest,
          targets: [baseRequest.targets[0], baseRequest.targets[0]],
        },
        rollD20,
      ),
    ).toThrow("multiattack affliction target ids must be unique");
    expect(rollD20).not.toHaveBeenCalled();

    expect(() =>
      executePowerMultiattackWithAffliction(
        createStartedEncounter(),
        sessionForTargets(),
        { ...baseRequest, targets: [baseRequest.targets[0]] },
        rollD20,
      ),
    ).toThrow("multiattack affliction requires at least two targets");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("emits one Progressive Affliction schedule per failed target", () => {
    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      { ...request(), power: powerWithModifier("progressiva") },
      vi
        .fn()
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(10)
        .mockReturnValueOnce(10),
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
    ).toEqual([5, 5]);
    expect(
      result.attacks.map((attack) => attack.progressiveAfflictionSchedule),
    ).toEqual(result.progressiveAfflictionSchedules);
  });

  it("emits one independent Concentration token per failed hit", () => {
    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      { ...request(), power: concentrationAfflictionPower },
      vi
        .fn()
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(10)
        .mockReturnValueOnce(10),
    );

    expect(result.concentrationAfflictions).toHaveLength(2);
    expect(
      result.attacks.map((target) => target.concentration?.targetId),
    ).toEqual(["villain-1", "villain-2"]);
    expect(
      result.concentrationAfflictions.map(
        (concentration) => concentration.nextMaintenanceTurnKey,
      ),
    ).toEqual(["2:hero-1", "2:hero-1"]);
  });

  it("does not emit Concentration tokens for a miss, resistance or third degree", () => {
    const missOrResisted = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      { ...request(), power: concentrationAfflictionPower },
      vi
        .fn()
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(20),
    );
    const thirdDegree = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      { ...request(), power: concentrationAfflictionPower },
      vi
        .fn()
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(1),
    );

    expect(missOrResisted.concentrationAfflictions).toEqual([]);
    expect(thirdDegree.concentrationAfflictions).toEqual([]);
  });

  it("does not schedule a miss or a resisted target", () => {
    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      { ...request(), power: powerWithModifier("progressiva") },
      vi
        .fn()
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(12)
        .mockReturnValueOnce(20),
    );

    expect(result.progressiveAfflictionSchedules).toEqual([]);
    expect(
      result.attacks.map((attack) => attack.progressiveAfflictionSchedule),
    ).toEqual([undefined, undefined]);
  });

  it("publishes a specialized Homing queue for every missed target", () => {
    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      request({ power: homingAfflictionPower }),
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
    expect(result.homing?.uses[0].use.use.modifiers).toEqual([
      { label: "Multiattack", value: -2 },
    ]);
  });

  it("preserves action context in the specialized Homing queue", () => {
    const result = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      request({
        power: homingAfflictionPower,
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

  it("retries a selected target with Affliction stages and a free action", () => {
    const initial = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      request({ power: homingAfflictionPower }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    const retry = executeHomingMultiTargetPowerAttackWithAffliction(
      advanceToNextHeroTurn(initial.encounter),
      initial.session,
      initial.homing as PowerHomingMultiTargetAfflictionRequest,
      "villain-2",
      vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(10),
    );

    expect(retry.attack.attack.execution.action).toMatchObject({
      type: "spend-action",
      actionType: "free",
    });
    expect(retry.attack.resistance?.outcome).toBe("failed");
    expect(retry.attack.application?.stage?.condition.conditionId).toBe(
      "atordoado",
    );
    expect(retry.homing).toMatchObject({
      attemptsRemaining: 1,
      nextTurnKey: "3:hero-1",
    });
    expect(retry.homing?.uses.map(({ use }) => use.use.targetId)).toEqual([
      "villain-1",
    ]);
  });

  it("keeps a selected target after an ordinary miss and consumes one attempt", () => {
    const initial = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      request({ power: homingAfflictionPower }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    const retry = executeHomingMultiTargetPowerAttackWithAffliction(
      advanceToNextHeroTurn(initial.encounter),
      initial.session,
      initial.homing as PowerHomingMultiTargetAfflictionRequest,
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

  it("publishes automatic failure for a Homing retry and closes only that target lock", () => {
    const initial = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionWithAbsentAbilities({ "villain-2": ["PRO"] }),
      request({
        power: homingAfflictionPower,
        targets: [
          request().targets[0],
          { ...request().targets[1], targetCharacter },
        ],
      }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );
    const rollD20 = vi.fn(() => 20);

    const retry = executeHomingMultiTargetPowerAttackWithAfflictionOutcome(
      advanceToNextHeroTurn(initial.encounter),
      initial.session,
      initial.homing as PowerHomingMultiTargetAfflictionRequest,
      "villain-2",
      rollD20,
    );

    expect(retry.kind).toBe("automatic-failure");
    if (retry.kind === "automatic-failure") {
      expect(retry.attack.execution.resolution.outcome).toBe("hit");
      expect(retry.attack.execution.action).toMatchObject({
        type: "spend-action",
        actionType: "free",
      });
      expect(retry.resistance).toBeNull();
      expect(retry.application).toBeNull();
      expect(retry.absentAbilities).toEqual(["PRO"]);
      expect(retry.consequence).toBe("not-applied");
      expect(retry.homing).toMatchObject({ attemptsRemaining: 1 });
      expect(retry.homing?.uses.map(({ use }) => use.use.targetId)).toEqual([
        "villain-1",
      ]);
      expect(retry.session.participants["villain-2"].conditions).toEqual([]);
    }
    expect(rollD20).toHaveBeenCalledTimes(1);
  });

  it("keeps a miss pending in the outcome-aware Homing queue", () => {
    const initial = executePowerMultiattackWithAffliction(
      createStartedEncounter(),
      sessionForTargets(),
      request({ power: homingAfflictionPower }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    const retry = executeHomingMultiTargetPowerAttackWithAfflictionOutcome(
      advanceToNextHeroTurn(initial.encounter),
      initial.session,
      initial.homing as PowerHomingMultiTargetAfflictionRequest,
      "villain-1",
      () => 1,
    );

    expect(retry.kind).toBe("resolved");
    if (retry.kind === "resolved") {
      expect(retry.use.attack.attack.execution.resolution.outcome).toBe("miss");
      expect(retry.use.attack.resistance).toBeNull();
      expect(retry.use.attack.application).toBeNull();
      expect(retry.use.homing).toMatchObject({ attemptsRemaining: 1 });
      expect(retry.use.homing?.uses.map(({ use }) => use.use.targetId)).toEqual(
        ["villain-1", "villain-2"],
      );
    }
  });

  it("continues rejecting Concentration before rolling", () => {
    const rollD20 = vi.fn(() => 12);

    expect(() =>
      executePowerMultiattackWithAffliction(
        createStartedEncounter(),
        sessionForTargets(),
        { ...request(), power: powerWithModifier("concentracao") },
        rollD20,
      ),
    ).toThrow("multiattack affliction does not support concentration");
    expect(rollD20).not.toHaveBeenCalled();
  });
});
