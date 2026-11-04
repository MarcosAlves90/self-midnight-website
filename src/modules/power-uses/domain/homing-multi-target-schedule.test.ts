import { describe, expect, it } from "vitest";

import type { Power } from "../../powers";
import type { PowerHomingMultiTargetAfflictionRequest } from "./execute-power-attack-homing-multi-target-affliction";
import type { PowerHomingMultiTargetDamageResistanceRequest } from "./execute-power-attack-homing-multi-target-damage";
import type {
  PowerHomingMultiTargetWeakenRequest,
  PowerHomingMultiTargetWeakenUse,
} from "./execute-power-attack-homing-multi-target-weaken";
import {
  createHomingMultiTargetAfflictionSchedule,
  type HomingMultiTargetAfflictionSchedule,
} from "./homing-multi-target-affliction-schedule";
import {
  createHomingMultiTargetDamageSchedule,
  type HomingMultiTargetDamageSchedule,
} from "./homing-multi-target-damage-schedule";
import {
  createHomingMultiTargetWeakenSchedule,
  type HomingMultiTargetWeakenSchedule,
} from "./homing-multi-target-weaken-schedule";
import {
  consumeHomingMultiTargetSchedules,
  createHomingMultiTargetScheduleState,
  enqueueHomingMultiTargetSchedules,
  splitHomingMultiTargetScheduleState,
  validateHomingMultiTargetScheduleState,
  type HomingMultiTargetScheduleEntry,
} from "./homing-multi-target-schedule";

const power: Power = {
  id: "homing-union-power",
  name: "Poder teleguiado",
  effects: [
    {
      id: "dano",
      name: "Dano",
      baseCost: 1,
      description: "Ataque à distância",
      category: "ataque",
      action: "padrao",
      range: "distancia",
      duration: "instantaneo",
    },
    {
      id: "aflicao",
      name: "Aflição",
      baseCost: 1,
      description: "Ataque à distância",
      category: "ataque",
      action: "padrao",
      range: "distancia",
      duration: "instantaneo",
    },
    {
      id: "enfraquecer",
      name: "Enfraquecer",
      baseCost: 1,
      description: "Ataque à distância",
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
      id: "homing-1",
      modifierId: "teleguiado",
      modifier: {
        id: "teleguiado",
        name: "Teleguiado",
        type: "extra",
        costPerRank: 1,
        isFlat: true,
        description: "Tenta novamente no próximo turno",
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

function baseUse(effectId: string, targetId: string) {
  return {
    use: {
      power,
      actorId: "alice",
      targetId,
      rule: { effectId, actionType: "standard" as const },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 10, kind: "defesa" as const },
    },
    resistanceModifiers: [],
  };
}

function damageRequest(
  nextTurnKey = "2:alice",
): PowerHomingMultiTargetDamageResistanceRequest {
  return {
    uses: [{ use: baseUse("dano", "bob") }],
    attemptsRemaining: 1,
    nextTurnKey,
  };
}

function afflictionRequest(
  nextTurnKey = "2:alice",
): PowerHomingMultiTargetAfflictionRequest {
  return {
    uses: [
      {
        use: {
          ...baseUse("aflicao", "cara"),
          conditionInstanceIdPrefix: "union-cara",
        },
      },
    ],
    attemptsRemaining: 1,
    nextTurnKey,
  };
}

function weakenRequest(
  nextTurnKey = "2:alice",
): PowerHomingMultiTargetWeakenRequest {
  const use: PowerHomingMultiTargetWeakenUse = {
    use: {
      ...baseUse("enfraquecer", "dora"),
      traitId: "forca",
    },
    effectRank: 3,
  };
  return { uses: [use], attemptsRemaining: 1, nextTurnKey };
}

function schedules() {
  const damage = createHomingMultiTargetDamageSchedule(damageRequest(), "bob");
  const affliction = createHomingMultiTargetAfflictionSchedule(
    afflictionRequest(),
    "cara",
  );
  const weaken = createHomingMultiTargetWeakenSchedule(weakenRequest(), "dora");
  return { damage, affliction, weaken };
}

describe("versioned Homing multi-target schedule union", () => {
  it("round-trips every specialized schedule without losing rule fields", () => {
    const { damage, affliction, weaken } = schedules();
    const sources = {
      damage: { pending: [damage] },
      affliction: { pending: [affliction] },
      weaken: { pending: [weaken] },
    };
    const before = structuredClone(sources);
    const state = createHomingMultiTargetScheduleState(sources);

    expect(state).toEqual({
      version: 1,
      pending: [
        { kind: "damage", schedule: damage },
        { kind: "affliction", schedule: affliction },
        { kind: "weaken", schedule: weaken },
      ],
    });
    expect(splitHomingMultiTargetScheduleState(state)).toEqual({
      damage: { pending: [damage] },
      affliction: { pending: [affliction] },
      weaken: { pending: [weaken] },
    });
    expect(weaken.request.uses[0]).toMatchObject({
      effectRank: 3,
      use: { traitId: "forca" },
    });
    expect(affliction.request.uses[0].use.conditionInstanceIdPrefix).toBe(
      "union-cara",
    );
    expect(sources).toEqual(before);
  });

  it("replaces only the same kind and occurrence, then consumes the exact turn", () => {
    const { damage, affliction, weaken } = schedules();
    const replacement = createHomingMultiTargetDamageSchedule(
      damageRequest(),
      "bob",
      damage.id,
    );
    const state = enqueueHomingMultiTargetSchedules(
      createHomingMultiTargetScheduleState({
        damage: { pending: [damage] },
        affliction: { pending: [affliction] },
        weaken: { pending: [weaken] },
      }),
      [{ kind: "damage", schedule: replacement }],
    );

    const consumed = consumeHomingMultiTargetSchedules(state, "2:alice");

    expect(consumed.due).toEqual([
      { kind: "damage", schedule: replacement },
      { kind: "affliction", schedule: affliction },
      { kind: "weaken", schedule: weaken },
    ]);
    expect(consumed.state.pending).toEqual([]);
  });

  it("rejects unsupported versions, unknown kinds and invalid specialized entries", () => {
    const { damage } = schedules();
    const entry: HomingMultiTargetScheduleEntry = {
      kind: "damage",
      schedule: damage,
    };

    expect(() =>
      validateHomingMultiTargetScheduleState({ version: 2, pending: [] }),
    ).toThrow("version is unsupported");
    expect(() =>
      validateHomingMultiTargetScheduleState({
        version: 1,
        pending: [{ kind: "unknown", schedule: damage }],
      }),
    ).toThrow("kind is unsupported");
    expect(() =>
      validateHomingMultiTargetScheduleState({ version: 1, pending: [entry] }),
    ).not.toThrow();
  });
});
