import { expireFortuneIncomingTurn } from "../../session-state/domain/fortune-scene";
import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import { applySessionEvent, createSessionState } from "../../session-state";
import type { Effect, ModifierInstance, Power } from "../../powers";
import {
  executePowerAttackWithDamageResistance,
  type PowerAttackWithDamageResistanceRequest,
} from "./execute-power-attack-damage-resistance";

const effect: Effect = {
  id: "dano",
  name: "Dano",
  baseCost: 1,
  description: "Dano físico",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const power: Power = {
  id: "power-1",
  name: "Rajada",
  effects: [effect],
  rank: 5,
  descriptors: [],
  modifiers: [],
};

const targetCharacter = {
  attributes: [
    { id: "VIG", value: 3 },
    { id: "LUT", value: 4 },
    { id: "AGI", value: 5 },
    { id: "PRO", value: 2 },
  ],
  defenses: {
    aparar: 0,
    esquiva: 0,
    fortitude: 0,
    resistencia: 5,
    vontade: 0,
  },
};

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

const imperviousProtectionPower: Power = {
  id: "power-impervious-protection-1",
  name: "Armadura impenetrável",
  effects: [protectionEffect],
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

const penetratingPower: Power = {
  ...power,
  id: "power-penetrating-1",
  rank: 4,
  modifiers: [
    {
      id: "penetrating-1",
      modifierId: "penetrante",
      modifier: {
        id: "penetrante",
        name: "Penetrante",
        type: "extra",
        costPerRank: 1,
        description: "Supera resistência impenetrável.",
      },
      options: { rank: 2 },
    } satisfies ModifierInstance,
  ],
};

const invalidPenetratingPower: Power = {
  ...penetratingPower,
  id: "power-penetrating-invalid-1",
  modifiers: [
    {
      ...penetratingPower.modifiers[0],
      options: { rank: 5 },
    },
  ],
};

const fullRankPower: Power = {
  ...power,
  id: "power-full-rank-1",
  rank: 6,
};

const temporaryModifier = {
  id: "cover-1",
  participantId: "villain-1",
  label: "Cobertura",
  value: 1,
  appliesTo: ["salvamento"] as const,
  consumption: "next-applicable-check" as const,
};

function createStartedEncounter() {
  let encounter = createEncounterState("encounter-1");
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "villain-1", label: "Vilão", initiative: 5 },
  }).state;
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

type RequestOverrides = Partial<PowerAttackWithDamageResistanceRequest> & {
  targetCharacter?: typeof targetCharacter & { powers?: readonly Power[] };
};

function request(overrides: RequestOverrides = {}) {
  return {
    use: {
      power,
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "dano", actionType: "standard" as const },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 15, kind: "defesa" as const },
    },
    resistanceModifiers: [{ label: "Poder", value: 2 }],
    ...overrides,
  } satisfies PowerAttackWithDamageResistanceRequest & RequestOverrides;
}

function createSessionWithTemporaryModifier() {
  return applySessionEvent(createSessionState(), {
    type: "apply-temporary-modifier",
    modifier: temporaryModifier,
  }).state;
}

function createSessionWithWeakenedVigor() {
  return applySessionEvent(createSessionState(), {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "weaken-vigor",
      participantId: "villain-1",
      traitId: "VIG",
      points: 2,
      maximum: 5,
    },
  }).state;
}

describe("damage resistance character integration", () => {
  it("counts only the highest active Inspire once in a character-backed resistance", () => {
    const encounter = createStartedEncounter();
    const base = applySessionEvent(createSessionState(), {
      type: "register-participant", participantId: "villain-1", kind: "character",
    }).state;
    const session = { ...base, fortuneScene: { inspirations: [
      { actorId: "a", allyIds: ["villain-1"], rank: 3, active: true },
      { actorId: "b", allyIds: ["villain-1"], rank: 2, active: true },
    ] } };
    const victim = { ...targetCharacter, attributes: targetCharacter.attributes.map((field) =>
      field.id === "VIG" ? { ...field, value: 0 } : field) };
    const input = request({ targetCharacter: victim, resistanceModifiers: [] });
    const roll = (d20: number) => vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(d20);
    const weak = executePowerAttackWithDamageResistance(encounter, session, input, roll(10));
    expect(weak.resistance?.check).toMatchObject({ total: 18, outcome: "failure" });
    expect(weak.resistance?.request.modifiers.filter(({ label }) => label.includes("Inspiração")))
      .toEqual([{ label: "Inspiração", value: 3 }]);
    expect(weak.session.fortuneScene).toEqual(session.fortuneScene);
    const sufficient = executePowerAttackWithDamageResistance(encounter, session, input, roll(12));
    expect(sufficient.resistance?.check).toMatchObject({ total: 20, outcome: "success" });
    const expired = executePowerAttackWithDamageResistance(encounter, expireFortuneIncomingTurn(session, "a"), input, roll(10));
    expect(expired.resistance?.check.total).toBe(17);
  });

  it("adds the target Toughness before manual and temporary modifiers", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionWithTemporaryModifier(),
      request({ targetCharacter }),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(10),
    );

    expect(result.resistance?.request.modifiers).toEqual([
      { label: "Resistência", value: 8 },
      { label: "Poder", value: 2 },
      { label: "Cobertura", value: 1 },
    ]);
    expect(result.resistance?.request.difficulty).toEqual({
      label: "CD de Resistência",
      value: 20,
      kind: "cd",
    });
    expect(result.resistance?.check.total).toBe(21);
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [],
    );
  });

  it("projects weakened VIG into Toughness without mutating the character", () => {
    const beforeCharacter = structuredClone(targetCharacter);
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionWithWeakenedVigor(),
      request({ targetCharacter, resistanceModifiers: [] }),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(15),
    );

    expect(result.resistance?.request.modifiers).toEqual([
      { label: "Resistência", value: 7 },
    ]);
    expect(targetCharacter).toEqual(beforeCharacter);
  });

  it("preserves legacy resistance modifiers without a target character", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(15),
    );

    expect(result.resistance?.request.modifiers).toEqual([
      { label: "Poder", value: 2 },
    ]);
  });

  it("does not project or consume the target character on a missed attack", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionWithTemporaryModifier(),
      request({ targetCharacter }),
      vi.fn().mockReturnValueOnce(1),
    );

    expect(result.resistance).toBeNull();
    expect(result.session.participants["villain-1"].temporaryModifiers).toEqual(
      [temporaryModifier],
    );
  });

  it("ignores Damage at or below Impervious threshold", () => {
    const rollD20 = vi.fn(() => 15);
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request({
        targetCharacter: {
          ...targetCharacter,
          powers: [imperviousProtectionPower],
        },
      }),
      rollD20,
    );

    expect(result.resistance).toBeNull();
    expect(result.consequence).toBeNull();
    expect(rollD20).toHaveBeenCalledTimes(1);
  });

  it("checks Impervious before applying the Multiattack resistance bonus", () => {
    const multiattackPower: Power = {
      ...power,
      id: "power-multiattack-impervious-1",
      modifiers: [
        {
          id: "multiattack-impervious-1",
          modifierId: "multiataque",
          modifier: {
            id: "multiataque",
            name: "Multiataque",
            type: "extra",
            costPerRank: 1,
            description: "Atinge um alvo múltiplas vezes.",
          },
        } satisfies ModifierInstance,
      ],
    };
    const rollD20 = vi.fn(() => 19);

    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request({
        use: { ...request().use, power: multiattackPower },
        targetCharacter: {
          ...targetCharacter,
          powers: [imperviousProtectionPower],
        },
      }),
      rollD20,
    );

    expect(result.resistance).toBeNull();
    expect(result.consequence).toBeNull();
    expect(rollD20).toHaveBeenCalledTimes(1);
  });

  it("uses the Penetrating rank when Impervious would ignore the Damage", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request({
        use: {
          ...request().use,
          power: penetratingPower,
        },
        targetCharacter: {
          ...targetCharacter,
          powers: [imperviousProtectionPower],
        },
      }),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(10),
    );

    expect(result.resistance?.request.difficulty).toEqual({
      label: "CD de Resistência",
      value: 17,
      kind: "cd",
    });
  });

  it("uses the full Damage rank above the Impervious threshold", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request({
        use: {
          ...request().use,
          power: fullRankPower,
        },
        targetCharacter: {
          ...targetCharacter,
          powers: [imperviousProtectionPower],
        },
      }),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(10),
    );

    expect(result.resistance?.request.difficulty).toEqual({
      label: "CD de Resistência",
      value: 21,
      kind: "cd",
    });
  });

  it("rejects Penetrating rank above the Damage rank before attacking", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executePowerAttackWithDamageResistance(
        createStartedEncounter(),
        createSessionState(),
        request({
          use: {
            ...request().use,
            power: invalidPenetratingPower,
          },
        }),
        rollD20,
      ),
    ).toThrow("damage penetrating rank cannot exceed effect rank");
    expect(rollD20).not.toHaveBeenCalled();
  });
});
