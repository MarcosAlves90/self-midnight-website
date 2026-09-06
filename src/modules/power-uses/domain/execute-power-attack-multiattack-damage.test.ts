import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import { createSessionState } from "../../session-state";
import type { ModifierInstance, Power } from "../../powers";
import {
  executePowerMultiattackWithDamageResistance,
  type PowerMultiattackDamageRequest,
} from "./execute-power-attack-multiattack-damage";
import {
  executeHomingMultiTargetPowerAttackWithDamageResistance,
  type PowerHomingMultiTargetDamageResistanceRequest,
} from "./execute-power-attack-homing-multi-target-damage";

const power: Power = {
  id: "multiattack-damage-power-1",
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
      id: "multiattack-damage-1",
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

const secondaryEffectPower: Power = {
  ...power,
  id: "multiattack-secondary-effect-power-1",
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

const homingPower: Power = {
  ...power,
  id: "multiattack-homing-damage-power-1",
  name: "Rajada múltipla teleguiada",
  effects: [{ ...power.effects[0], range: "distancia" }],
  modifiers: [
    ...power.modifiers,
    {
      id: "homing-damage-1",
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
      id: "homing-damage-2",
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

const imperviousProtectionPower: Power = {
  id: "impervious-protection-1",
  name: "Armadura impenetrável",
  effects: [
    {
      id: "protecao",
      name: "Proteção",
      baseCost: 1,
      description: "Bônus de Resistência",
      category: "defesa",
      action: "nenhuma",
      range: "pessoal",
      duration: "permanente",
    },
  ],
  rank: 4,
  descriptors: [],
  modifiers: [
    {
      id: "impervious-1",
      modifierId: "impenetravel",
      modifier: {
        id: "impenetravel",
        name: "Impenetrável",
        type: "extra",
        costPerRank: 1,
        description: "Ignora dano de baixa graduação.",
      },
      options: { rank: 9 },
    } satisfies ModifierInstance,
  ],
  effectOptions: { protecao: { rank: 4 } },
};

const imperviousTargetCharacter: NonNullable<
  PowerMultiattackDamageRequest["targets"][number]["targetCharacter"]
> = {
  attributes: [{ id: "VIG", value: 3 }],
  defenses: {
    aparar: 0,
    esquiva: 0,
    fortitude: 0,
    resistencia: 5,
    vontade: 0,
  },
  powers: [imperviousProtectionPower],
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

function advanceToNextHeroTurn(
  encounter: ReturnType<typeof createStartedEncounter>,
) {
  let current = encounter;
  for (let index = 0; index < 3; index += 1) {
    current = applyEncounterEvent(current, { type: "advance-turn" }).state;
  }
  return current;
}

function target(
  targetId: string,
  resistanceModifiers: PowerMultiattackDamageRequest["targets"][number]["resistanceModifiers"] = [],
  defenseValue = 10,
) {
  return {
    targetId,
    targetDefense: {
      label: "Esquiva",
      value: defenseValue,
      kind: "defesa" as const,
    },
    resistanceModifiers,
  };
}

function request(
  overrides: Partial<PowerMultiattackDamageRequest> = {},
): PowerMultiattackDamageRequest {
  return {
    power,
    actorId: "hero-1",
    rule: { effectId: "dano", actionType: "standard" },
    modifiers: [],
    targets: [target("villain-1"), target("villain-2")],
    ...overrides,
  };
}

describe("executePowerMultiattackWithDamageResistance", () => {
  it("resolves resistance only for hits and consumes one action", () => {
    const roller = vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(1);

    const result = executePowerMultiattackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request(),
      roller,
    );

    expect(
      result.attacks.map((entry) => entry.attack.resolution.outcome),
    ).toEqual(["hit", "miss"]);
    expect(result.attacks[0].resistance?.outcome).toBe("failed");
    expect(result.attacks[0].consequence?.events).not.toHaveLength(0);
    expect(result.attacks[1].resistance).toBeNull();
    expect(result.attacks[1].consequence).toBeNull();
    expect(result.events).toEqual(result.attacks[0].events);
    expect(roller).toHaveBeenCalledTimes(3);
    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
  });

  it("chains independent resistance results and session events in target order", () => {
    const result = executePowerMultiattackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request({
        targets: [
          target("villain-1", [{ label: "Resistência", value: 5 }]),
          target("villain-2", [{ label: "Resistência", value: 20 }]),
        ],
      }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(20),
    );

    expect(result.attacks.every((entry) => entry.resistance !== null)).toBe(
      true,
    );
    expect(result.attacks[0].consequence?.degree).toBeGreaterThan(0);
    expect(result.attacks[1].consequence?.changed).toBe(false);
    expect(result.events).toEqual([
      ...result.attacks[0].events,
      ...result.attacks[1].events,
    ]);
    expect(result.session.participants["villain-1"].conditions).not.toEqual([]);
    expect(result.session.participants["villain-2"]).toBeUndefined();
  });

  it("rejects a target without resistance modifiers before consuming the action", () => {
    const encounter = createStartedEncounter();
    const before = structuredClone(encounter);
    const roller = vi.fn(() => 15);
    const invalidTarget = {
      ...target("villain-1"),
      resistanceModifiers: undefined,
    };

    expect(() =>
      executePowerMultiattackWithDamageResistance(
        encounter,
        createSessionState(),
        request({ targets: [invalidTarget as never, target("villain-2")] }),
        roller,
      ),
    ).toThrow("resistance modifiers must be a list");
    expect(roller).not.toHaveBeenCalled();
    expect(encounter).toEqual(before);
  });

  it("emits a full-rank Secondary Effect schedule for each successful target", () => {
    const result = executePowerMultiattackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request({ power: secondaryEffectPower }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(15),
    );

    expect(
      result.attacks.map((entry) => entry.attack.resolution.outcome),
    ).toEqual(["hit", "miss"]);
    expect(result.attacks[0].secondaryEffect).toMatchObject({
      initialTurnKey: "1:hero-1",
      damageRank: 5,
      use: { targetId: "villain-1" },
    });
    expect(result.attacks[1].secondaryEffect).toBeUndefined();
    expect(result.secondaryEffects).toHaveLength(1);
    expect(result.secondaryEffects[0].damageRank).toBe(5);
    expect(
      result.secondaryEffectSchedules.map((schedule) => schedule.dueTurnKey),
    ).toEqual(["2:hero-1"]);
  });

  it("skips resistance for an impervious target when no Penetrating rank applies", () => {
    const roller = vi
      .fn()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(15);

    const result = executePowerMultiattackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request({
        targets: [
          {
            ...target("villain-1"),
            targetCharacter: imperviousTargetCharacter,
          },
          target("villain-2"),
        ],
      }),
      roller,
    );

    expect(result.attacks[0].attack.resolution.outcome).toBe("hit");
    expect(result.attacks[0].resistance).toBeNull();
    expect(result.attacks[0].consequence).toBeNull();
    expect(roller).toHaveBeenCalledTimes(3);
  });

  it("does not add the single-target Multiattack resistance bonus", () => {
    const result = executePowerMultiattackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request({
        targets: [
          target("villain-1", [{ label: "Resistência", value: 3 }], 5),
          target("villain-2"),
        ],
      }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(15),
    );

    expect(result.attacks[0].attack.resolution.check.degree).toBe(2);
    expect(result.attacks[0].resistance?.request.difficulty.value).toBe(20);
    expect(result.attacks[0].resistance?.outcome).toBe("failed");
  });

  it("publishes a specialized Homing queue for every missed target", () => {
    const result = executePowerMultiattackWithDamageResistance(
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
    expect(result.homing?.uses[0].use.use.modifiers).toEqual([
      { label: "Multiattack", value: -2 },
    ]);
  });

  it("retries a selected target with the complete Damage consequence", () => {
    const initial = executePowerMultiattackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request({ power: homingPower }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );
    const pending =
      initial.homing as PowerHomingMultiTargetDamageResistanceRequest;

    const retry = executeHomingMultiTargetPowerAttackWithDamageResistance(
      advanceToNextHeroTurn(initial.encounter),
      initial.session,
      pending,
      "villain-2",
      vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1),
    );

    expect(retry.attack.attack.execution.action).toMatchObject({
      actionType: "free",
      participantId: "hero-1",
    });
    expect(retry.attack.attack.homing).toBeUndefined();
    expect(retry.attack.resistance?.request.difficulty.value).toBe(25);
    expect(retry.attack.consequence).not.toBeNull();
    expect(retry.homing).toMatchObject({
      attemptsRemaining: 1,
      nextTurnKey: "3:hero-1",
    });
    expect(retry.homing?.uses.map(({ use }) => use.use.targetId)).toEqual([
      "villain-1",
    ]);
  });

  it("keeps a selected target after an ordinary miss and consumes one attempt", () => {
    const initial = executePowerMultiattackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request({ power: homingPower }),
      vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1),
    );

    const retry = executeHomingMultiTargetPowerAttackWithDamageResistance(
      advanceToNextHeroTurn(initial.encounter),
      initial.session,
      initial.homing as PowerHomingMultiTargetDamageResistanceRequest,
      "villain-1",
      () => 1,
    );

    expect(retry.attack.attack.execution.resolution.outcome).toBe("miss");
    expect(retry.attack.resistance).toBeNull();
    expect(retry.homing).toMatchObject({ attemptsRemaining: 1 });
    expect(retry.homing?.uses.map(({ use }) => use.use.targetId)).toEqual([
      "villain-1",
      "villain-2",
    ]);
  });
});
