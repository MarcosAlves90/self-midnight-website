import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import type { Effect, Power } from "../../powers";
import { applySessionEvent, createSessionState } from "../../session-state";
import {
  executePowerAttack,
  executeHomingPowerAttack,
  type PowerHomingBreakReason,
  type PowerAttackUseRequest,
} from "./execute-power-attack";

const effect: Effect = {
  id: "strike-1",
  name: "Golpe",
  baseCost: 1,
  description: "Um ataque simples",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const power: Power = {
  id: "power-1",
  name: "Golpe do herói",
  effects: [effect],
  rank: 5,
  descriptors: ["energia"],
  modifiers: [],
};

const reactionPower: Power = {
  ...power,
  effects: [{ ...effect, action: "reacao" }],
  effectOptions: {
    "strike-1": {
      reactionTrigger: {
        kind: "attacked",
        description: "quando o usuário é atacado",
      },
    },
  },
};

const reactionExtraPower: Power = {
  ...power,
  effectOptions: {
    "strike-1": {
      reactionTrigger: {
        kind: "attacked",
        description: "quando o usuário é atacado",
      },
    },
  },
  modifiers: [
    {
      id: "reaction-1",
      modifierId: "reacao",
      modifier: {
        id: "reacao",
        name: "Reação",
        type: "extra",
        costPerRank: 1,
        description: "Muda a ação do efeito para reação.",
      },
      appliesTo: ["strike-1"],
    },
  ],
};

const homingPower: Power = {
  ...power,
  id: "homing-power-1",
  effects: [
    {
      ...effect,
      id: "ranged-strike-1",
      range: "distancia",
    },
  ],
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
        description: "Ganha tentativas adicionais de ataque.",
      },
      options: { rank: 2 },
    },
  ],
};

function createStartedEncounter(): EncounterState {
  let state = createEncounterState("encounter-1");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "villain-1", label: "Vilão", initiative: 5 },
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function recordReactionTrigger(
  encounter: EncounterState,
  trigger: { id: string; kind: string; participantId: string },
): EncounterState {
  return applyEncounterEvent(encounter, {
    type: "record-reaction-trigger",
    trigger,
  } as never).state;
}

function useRequest(
  overrides: Partial<PowerAttackUseRequest> = {},
): PowerAttackUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetId: "villain-1",
    rule: { effectId: "strike-1", actionType: "standard" },
    modifiers: [{ label: "Ataque", value: 2 }],
    targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
    ...overrides,
  };
}

function homingRequest(
  overrides: Partial<PowerAttackUseRequest> = {},
): PowerAttackUseRequest {
  return {
    power: homingPower,
    actorId: "hero-1",
    targetId: "villain-1",
    rule: { effectId: "ranged-strike-1", actionType: "standard" },
    modifiers: [{ label: "Ataque", value: 2 }],
    targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
    ...overrides,
  };
}

describe("power attack use", () => {
  it.each<PowerHomingBreakReason>([
    "concealment",
    "countered",
    "different-target",
  ])("does not schedule Homing after a %s lock break", (homingBreakReason) => {
    const result = executePowerAttack(
      createStartedEncounter(),
      homingRequest({
        rule: {
          effectId: "ranged-strike-1",
          actionType: "standard",
          homingBreakReason,
        },
      }),
      () => 1,
    );

    expect(result.execution.resolution.outcome).toBe("miss");
    expect(result.homing).toBeUndefined();
  });

  it("rejects a scheduled Homing retry after its lock is broken before rolling", () => {
    let encounter = createStartedEncounter();
    encounter = applyEncounterEvent(encounter, { type: "advance-turn" }).state;
    encounter = applyEncounterEvent(encounter, { type: "advance-turn" }).state;
    const roller = vi.fn(() => 15);
    const retry = {
      use: homingRequest({
        rule: {
          effectId: "ranged-strike-1",
          actionType: "standard",
          homingBreakReason: "countered",
        },
      }),
      attemptsRemaining: 2,
      nextTurnKey: "2:hero-1",
    };

    expect(() => executeHomingPowerAttack(encounter, retry, roller)).toThrow(
      "homing retry lock is no longer valid",
    );
    expect(roller).not.toHaveBeenCalled();
  });

  it("returns bounded Homing retries after a ranged attack misses", () => {
    const result = executePowerAttack(
      createStartedEncounter(),
      homingRequest(),
      () => 1,
    );

    expect(result.homing).toMatchObject({
      attemptsRemaining: 2,
      nextTurnKey: "2:hero-1",
      use: homingRequest(),
    });
  });

  it("retries Homing only at the requested next turn and spends a free action", () => {
    let encounter = createStartedEncounter();
    encounter = applyEncounterEvent(encounter, { type: "advance-turn" }).state;
    encounter = applyEncounterEvent(encounter, { type: "advance-turn" }).state;
    const retry = {
      use: homingRequest({ actionNature: "mental" }),
      attemptsRemaining: 2,
      nextTurnKey: "2:hero-1",
    };

    const result = executeHomingPowerAttack(encounter, retry, () => 1);

    expect(result.execution.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "free",
      actionNature: "mental",
    });
    expect(result.homing).toMatchObject({
      attemptsRemaining: 1,
      nextTurnKey: "3:hero-1",
    });
    expect(result.execution.encounter.actionsByParticipant["hero-1"]).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
  });

  it("rejects Homing on a non-ranged effect before rolling", () => {
    const rollD20 = vi.fn(() => 1);

    expect(() =>
      executePowerAttack(
        createStartedEncounter(),
        useRequest({
          power: { ...homingPower, effects: [effect] },
          rule: { effectId: "strike-1", actionType: "standard" },
        }),
        rollD20,
      ),
    ).toThrow("homing requires distance range");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("forwards session restrictions to the attack action engine", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "dazed-1",
        participantId: "hero-1",
        conditionId: "tonto",
        label: "Tonto",
        components: ["action"],
      },
    }).state;

    expect(() =>
      executePowerAttack(
        createStartedEncounter(),
        useRequest({ rule: { effectId: "strike-1", actionType: "move" } }),
        () => 15,
        session,
      ),
    ).toThrow("dazed participant cannot take move or full action");
  });

  it("forwards physical action nature to block a Paralyzed power attack", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "paralyzed-1",
        participantId: "hero-1",
        conditionId: "paralyzed",
        label: "Paralyzed",
        components: ["action", "movement"],
      },
    }).state;
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerAttack(
        createStartedEncounter(),
        useRequest({ actionNature: "physical" }),
        roller,
        session,
      ),
    ).toThrow("paralyzed participant cannot take physical action");
    expect(roller).not.toHaveBeenCalled();
  });

  it("forwards mental action nature and preserves it in the power attack result", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "paralyzed-1",
        participantId: "hero-1",
        conditionId: "paralyzed",
        label: "Paralyzed",
        components: ["action", "movement"],
      },
    }).state;

    const result = executePowerAttack(
      createStartedEncounter(),
      useRequest({ actionNature: "mental" }),
      () => 15,
      session,
    );

    expect(result.request.actionNature).toBe("mental");
    expect(result.execution.action).toMatchObject({ actionNature: "mental" });
  });

  it("rejects a close attack from Debilitated Fighting before rolling", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "debilitated-fighting-1",
        participantId: "hero-1",
        conditionId: "debilitated-fighting",
        label: "Debilitated Fighting",
        components: ["condition"],
      },
    }).state;
    const roller = vi.fn(() => 15);
    const before = structuredClone(session);

    expect(() =>
      executePowerAttack(
        createStartedEncounter(),
        useRequest({ modifiers: [] }),
        roller,
        session,
      ),
    ).toThrow("debilitated Fighting cannot make close attacks");
    expect(roller).not.toHaveBeenCalled();
    expect(session).toEqual(before);
  });

  it("allows a ranged attack while only Fighting is Debilitated", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "debilitated-fighting-1",
        participantId: "hero-1",
        conditionId: "debilitated-fighting",
        label: "Debilitated Fighting",
        components: ["condition"],
      },
    }).state;

    const result = executePowerAttack(
      createStartedEncounter(),
      homingRequest({ modifiers: [] }),
      () => 15,
      session,
    );

    expect(result.execution.resolution.outcome).toBe("hit");
  });

  it("rejects an invalid power attack action nature before rolling", () => {
    const roller = vi.fn(() => 15);
    const request = {
      ...useRequest(),
      actionNature: "unknown",
    } as never;

    expect(() =>
      executePowerAttack(createStartedEncounter(), request, roller),
    ).toThrow("power attack action nature is invalid");
    expect(roller).not.toHaveBeenCalled();
  });

  it("projects Prone attack modifiers from the power range without mutating session", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "prone-1",
        participantId: "hero-1",
        conditionId: "prone",
        label: "Prone",
        components: ["movement", "attack"],
      },
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "prone-2",
        participantId: "villain-1",
        conditionId: "caido",
        label: "Caído",
        components: ["movement", "attack"],
      },
    }).state;
    const before = structuredClone(session);

    const result = executePowerAttack(
      createStartedEncounter(),
      useRequest({ modifiers: [] }),
      () => 15,
      session,
    );

    expect(result.execution.resolution.check.request.modifiers).toEqual([
      { label: "Caído: ataque corpo a corpo", value: -5 },
      { label: "Alvo caído: ataque corpo a corpo", value: 5 },
    ]);
    expect(session).toEqual(before);
  });

  it("projects the attacker's specific condition without leaking the target condition", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "attack-impaired-1",
        participantId: "hero-1",
        conditionId: "attack-impaired",
        label: "Attack Impaired",
        components: ["check"],
      },
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "attack-disabled-1",
        participantId: "villain-1",
        conditionId: "attack-disabled",
        label: "Attack Disabled",
        components: ["check"],
      },
    }).state;
    const before = structuredClone(session);

    const result = executePowerAttack(
      createStartedEncounter(),
      useRequest({ modifiers: [] }),
      () => 15,
      session,
    );

    expect(result.execution.resolution.check.request.modifiers).toEqual([
      { label: "Attack Impaired", value: -2 },
    ]);
    expect(session).toEqual(before);
  });

  it("projects the attacker's weakened Fighting into the common attack check", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "weak-lut-1",
        participantId: "hero-1",
        traitId: "LUT",
        points: 2,
        maximum: 5,
      },
    }).state;
    const before = structuredClone(session);

    const result = executePowerAttack(
      createStartedEncounter(),
      useRequest({ modifiers: [] }),
      () => 15,
      session,
    );

    expect(result.execution.resolution.check.request.modifiers).toContainEqual({
      label: "Luta enfraquecida",
      value: -1,
    });
    expect(session).toEqual(before);
  });

  it("projects the attacker's weakened Dexterity into ranged attack checks", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "weak-des-1",
        participantId: "hero-1",
        traitId: "DES",
        points: 3,
        maximum: 5,
      },
    }).state;
    const before = structuredClone(session);

    const result = executePowerAttack(
      createStartedEncounter(),
      homingRequest({ modifiers: [] }),
      () => 15,
      session,
    );

    expect(result.execution.resolution.check.request.modifiers).toEqual([
      { label: "Destreza enfraquecida", value: -1 },
    ]);
    expect(session).toEqual(before);
  });

  it("rejects a physical power attack for an actor with absent Dexterity before rolling", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["DES"],
    }).state;
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerAttack(
        createStartedEncounter(),
        homingRequest({ modifiers: [] }),
        roller,
        session,
      ),
    ).toThrow("absent Dexterity cannot make physical attacks");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a physical power attack for an immobile Construct before rolling", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["FOR", "AGI"],
    }).state;
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerAttack(
        createStartedEncounter(),
        useRequest({ actionNature: "physical" }),
        roller,
        session,
      ),
    ).toThrow("absent Strength and Agility cannot make physical attacks");
    expect(roller).not.toHaveBeenCalled();
  });

  it("allows a mental power attack for an immobile Construct", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
      absentAbilities: ["FOR", "AGI"],
    }).state;

    const result = executePowerAttack(
      createStartedEncounter(),
      useRequest({ actionNature: "mental" }),
      () => 15,
      session,
    );

    expect(result.execution.resolution.outcome).toBe("hit");
    expect(result.execution.action).toMatchObject({ actionNature: "mental" });
  });

  it("projects the explicit Fighting condition scope into a power attack", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "fighting-impaired-1",
        participantId: "hero-1",
        conditionId: "fighting-impaired",
        label: "Fighting Impaired",
        components: ["check"],
      },
    }).state;

    const result = executePowerAttack(
      createStartedEncounter(),
      useRequest({ modifiers: [], checkTrait: "fighting" }),
      () => 15,
      session,
    );

    expect(result.execution.resolution.check.request).toMatchObject({
      checkTrait: "fighting",
      modifiers: [{ label: "Fighting Impaired", value: -2 }],
    });
  });

  it("projects ranged vulnerability against a prone target", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "prone-1",
        participantId: "villain-1",
        conditionId: "prone",
        label: "Prone",
        components: ["movement", "attack"],
      },
    }).state;

    const result = executePowerAttack(
      createStartedEncounter(),
      homingRequest({ modifiers: [] }),
      () => 15,
      session,
    );

    expect(result.execution.resolution.check.request.modifiers).toEqual([
      { label: "Alvo caído: ataque à distância", value: -5 },
    ]);
  });

  it("executes an existing power effect through the attack action engine", () => {
    const rollD20 = vi.fn(() => 15);

    const result = executePowerAttack(
      createStartedEncounter(),
      useRequest(),
      rollD20,
    );

    expect(result).toMatchObject({
      powerId: "power-1",
      effectId: "strike-1",
      effect: {
        rank: 5,
        action: "padrao",
        range: "perto",
        duration: "instantaneo",
      },
      execution: {
        resolution: { outcome: "hit" },
        encounter: {
          actionsByParticipant: {
            "hero-1": { standard: 0, move: 1, free: 1 },
          },
        },
      },
    });
    expect(rollD20).toHaveBeenCalledTimes(1);
  });

  it("uses the explicit rule action instead of inferring Effect.action", () => {
    const result = executePowerAttack(
      createStartedEncounter(),
      useRequest({ rule: { effectId: "strike-1", actionType: "move" } }),
      () => 15,
    );

    expect(result.execution.encounter.actionsByParticipant["hero-1"]).toEqual({
      standard: 1,
      move: 0,
      free: 1,
    });
  });

  it("forwards an emitted attack occurrence through the power action engine", () => {
    const result = executePowerAttack(
      createStartedEncounter(),
      useRequest({
        rule: {
          effectId: "strike-1",
          actionType: "standard",
          reactionTriggerId: "power-attack-1",
        },
      }),
      () => 15,
    );

    expect(result.execution.emittedReactionTrigger).toEqual({
      id: "power-attack-1",
      kind: "attacked",
      participantId: "villain-1",
      sourceParticipantId: "hero-1",
    });
  });

  it("rejects a rule whose effect is not present in the power before rolling", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executePowerAttack(
        createStartedEncounter(),
        useRequest({
          rule: { effectId: "missing-effect", actionType: "standard" },
        }),
        rollD20,
      ),
    ).toThrow("power effect was not found");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("forwards a contextual reaction outside the active turn", () => {
    const result = executePowerAttack(
      recordReactionTrigger(createStartedEncounter(), {
        id: "attack-1",
        kind: "attacked",
        participantId: "villain-1",
      }),
      useRequest({
        power: reactionPower,
        actorId: "villain-1",
        targetId: "hero-1",
        rule: {
          effectId: "strike-1",
          actionType: "reaction",
          reactionTrigger: {
            id: "attack-1",
            kind: "attacked",
            participantId: "villain-1",
          },
        },
      }),
      () => 15,
    );

    expect(result.execution.resolution.outcome).toBe("hit");
    expect(result.execution.action).toEqual({
      type: "spend-action",
      participantId: "villain-1",
      actionType: "reaction",
      reactionTrigger: {
        id: "attack-1",
        kind: "attacked",
        participantId: "villain-1",
      },
    });
  });

  it("executes standard-action effects with Reaction as reaction actions", () => {
    const result = executePowerAttack(
      recordReactionTrigger(createStartedEncounter(), {
        id: "attack-1",
        kind: "attacked",
        participantId: "villain-1",
      }),
      useRequest({
        power: reactionExtraPower,
        actorId: "villain-1",
        targetId: "hero-1",
        rule: {
          effectId: "strike-1",
          actionType: "reaction",
          reactionTrigger: {
            id: "attack-1",
            kind: "attacked",
            participantId: "villain-1",
          },
        },
      }),
      () => 15,
    );

    expect(result.effect.action).toBe("reacao");
    expect(result.execution.action).toMatchObject({
      type: "spend-action",
      actionType: "reaction",
    });
  });

  it("rejects a Reaction effect executed as a normal action before rolling", () => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerAttack(
        createStartedEncounter(),
        useRequest({
          power: reactionPower,
          rule: { effectId: "strike-1", actionType: "standard" },
        }),
        roller,
      ),
    ).toThrow("power reaction action does not match effect action");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a reaction action for a non-Reaction effect before rolling", () => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerAttack(
        createStartedEncounter(),
        useRequest({
          rule: { effectId: "strike-1", actionType: "reaction" },
        }),
        roller,
      ),
    ).toThrow("power reaction action does not match effect action");
    expect(roller).not.toHaveBeenCalled();
  });

  it("executes a reaction only when its configured trigger kind matches", () => {
    const result = executePowerAttack(
      recordReactionTrigger(createStartedEncounter(), {
        id: "attack-1",
        kind: "attacked",
        participantId: "villain-1",
      }),
      useRequest({
        power: reactionPower,
        actorId: "villain-1",
        targetId: "hero-1",
        rule: {
          effectId: "strike-1",
          actionType: "reaction",
          reactionTrigger: {
            id: "attack-1",
            kind: "attacked",
            participantId: "villain-1",
          },
        },
      }),
      () => 15,
    );

    expect(result.execution.resolution.outcome).toBe("hit");
  });

  it("rejects a mismatched reaction trigger before rolling", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executePowerAttack(
        createStartedEncounter(),
        useRequest({
          power: reactionPower,
          rule: {
            effectId: "strike-1",
            actionType: "reaction",
            reactionTrigger: {
              id: "damage-1",
              kind: "damaged",
              participantId: "hero-1",
            },
          },
        }),
        rollD20,
      ),
    ).toThrow("power reaction trigger kind does not match effect");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects a reaction effect without configured trigger before rolling", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executePowerAttack(
        createStartedEncounter(),
        useRequest({
          power: { ...power, effects: [{ ...effect, action: "reacao" }] },
          rule: {
            effectId: "strike-1",
            actionType: "reaction",
            reactionTrigger: {
              id: "attack-1",
              kind: "attacked",
              participantId: "hero-1",
            },
          },
        }),
        rollD20,
      ),
    ).toThrow("power reaction trigger is not configured");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("preserves the power and use request without mutation", () => {
    const request = useRequest();
    const beforePower = structuredClone(power);
    const beforeRequest = structuredClone(request);

    executePowerAttack(createStartedEncounter(), request, () => 15);

    expect(power).toEqual(beforePower);
    expect(request).toEqual(beforeRequest);
  });

  it("forwards routine mode to the attack action engine for defenseless targets", () => {
    const rollD20 = vi.fn(() => 1);

    const result = executePowerAttack(
      createStartedEncounter(),
      useRequest({
        rule: {
          effectId: "strike-1",
          actionType: "standard",
          defenselessMode: "routine",
        },
        targetDefense: {
          label: "Esquiva",
          value: 0,
          kind: "defesa",
          defenseless: true,
        },
      }),
      rollD20,
    );

    expect(rollD20).not.toHaveBeenCalled();
    expect(result.execution.resolution.check.request.d20).toBe(10);
    expect(result.execution.defenseless).toMatchObject({
      mode: "routine",
      criticalHit: false,
    });
  });
});
