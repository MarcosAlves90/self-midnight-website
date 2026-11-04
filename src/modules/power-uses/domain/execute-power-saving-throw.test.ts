import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import type { Effect, Power } from "../../powers";
import { applySessionEvent, createSessionState } from "../../session-state";
import {
  executePowerSavingThrow,
  type PowerSavingThrowUseRequest,
} from "./execute-power-saving-throw";

const effect: Effect = {
  id: "stun-1",
  name: "Atordoar",
  baseCost: 1,
  description: "Um efeito de salvamento",
  category: "controle",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const power: Power = {
  id: "power-1",
  name: "Rajada mental",
  effects: [effect],
  rank: 5,
  descriptors: ["mental"],
  modifiers: [],
};

const reactionPower: Power = {
  ...power,
  effects: [{ ...effect, action: "reacao" }],
  effectOptions: {
    "stun-1": {
      reactionTrigger: {
        kind: "attacked",
        description: "quando o usuário é atacado",
      },
    },
  },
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
  overrides: Partial<PowerSavingThrowUseRequest> = {},
): PowerSavingThrowUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetId: "villain-1",
    rule: {
      effectId: "stun-1",
      actionType: "standard",
      save: "fortitude",
    },
    modifiers: [{ label: "Poder", value: 2 }],
    difficulty: { label: "CD", value: 15, kind: "cd" },
    ...overrides,
  };
}

describe("power saving throw use", () => {
  it("executes an existing power effect through the saving throw action engine", () => {
    const rollD20 = vi.fn(() => 15);

    const result = executePowerSavingThrow(
      createStartedEncounter(),
      useRequest(),
      rollD20,
    );

    expect(result).toMatchObject({
      powerId: "power-1",
      effectId: "stun-1",
      effect: {
        rank: 5,
        action: "padrao",
        range: "perto",
        duration: "instantaneo",
      },
      execution: {
        resolution: { outcome: "resisted" },
        encounter: {
          actionsByParticipant: {
            "hero-1": { standard: 0, move: 1, free: 1 },
          },
        },
      },
    });
    expect(rollD20).toHaveBeenCalledTimes(1);
  });

  it("uses explicit save and action rules instead of inferring Effect fields", () => {
    const result = executePowerSavingThrow(
      createStartedEncounter(),
      useRequest({
        rule: {
          effectId: "stun-1",
          actionType: "move",
          save: "vontade",
        },
      }),
      () => 10,
    );

    expect(result.execution.request.savingThrow.save).toBe("vontade");
    expect(result.execution.encounter.actionsByParticipant["hero-1"]).toEqual({
      standard: 1,
      move: 0,
      free: 1,
    });
  });

  it("forwards physical action nature to block a Paralyzed power saving throw", () => {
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
      executePowerSavingThrow(
        createStartedEncounter(),
        useRequest({ actionNature: "physical" }),
        roller,
        session,
      ),
    ).toThrow("paralyzed participant cannot take physical action");
    expect(roller).not.toHaveBeenCalled();
  });

  it("forwards mental action nature and preserves it in the power saving result", () => {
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

    const result = executePowerSavingThrow(
      createStartedEncounter(),
      useRequest({ actionNature: "mental" }),
      () => 15,
      session,
    );

    expect(result.request.actionNature).toBe("mental");
    expect(result.execution.action).toMatchObject({ actionNature: "mental" });
  });

  it("rejects an invalid power saving action nature before rolling", () => {
    const roller = vi.fn(() => 15);
    const request = {
      ...useRequest(),
      actionNature: "unknown",
    } as never;

    expect(() =>
      executePowerSavingThrow(createStartedEncounter(), request, roller),
    ).toThrow("power saving throw action nature is invalid");
    expect(roller).not.toHaveBeenCalled();
  });

  it("derives difficulty from the selected effect rank when no override is given", () => {
    const request = { ...useRequest() };
    Reflect.deleteProperty(request, "difficulty");

    const result = executePowerSavingThrow(
      createStartedEncounter(),
      request,
      () => 10,
    );

    expect(result.execution.request.savingThrow.difficulty).toEqual({
      label: "CD",
      value: 15,
      kind: "cd",
    });
  });

  it("rejects a rule whose effect is not present in the power before rolling", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executePowerSavingThrow(
        createStartedEncounter(),
        useRequest({
          rule: {
            effectId: "missing-effect",
            actionType: "standard",
            save: "fortitude",
          },
        }),
        rollD20,
      ),
    ).toThrow("power effect was not found");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("forwards a contextual reaction outside the active turn", () => {
    const result = executePowerSavingThrow(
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
          effectId: "stun-1",
          actionType: "reaction",
          reactionTrigger: {
            id: "attack-1",
            kind: "attacked",
            participantId: "villain-1",
          },
          save: "fortitude",
        },
      }),
      () => 15,
    );

    expect(result.execution.resolution.outcome).toBe("resisted");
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

  it("rejects a Reaction effect executed as a normal action before rolling", () => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerSavingThrow(
        createStartedEncounter(),
        useRequest({
          power: reactionPower,
          rule: {
            effectId: "stun-1",
            actionType: "standard",
            save: "fortitude",
          },
        }),
        roller,
      ),
    ).toThrow("power reaction action does not match effect action");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a reaction action for a non-Reaction effect before rolling", () => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerSavingThrow(
        createStartedEncounter(),
        useRequest({
          rule: {
            effectId: "stun-1",
            actionType: "reaction",
            save: "fortitude",
          },
        }),
        roller,
      ),
    ).toThrow("power reaction action does not match effect action");
    expect(roller).not.toHaveBeenCalled();
  });

  it("executes a reaction save only when its configured trigger kind matches", () => {
    const result = executePowerSavingThrow(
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
          effectId: "stun-1",
          actionType: "reaction",
          reactionTrigger: {
            id: "attack-1",
            kind: "attacked",
            participantId: "villain-1",
          },
          save: "fortitude",
        },
      }),
      () => 15,
    );

    expect(result.execution.resolution.outcome).toBe("resisted");
  });

  it("rejects a mismatched reaction save trigger before rolling", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executePowerSavingThrow(
        createStartedEncounter(),
        useRequest({
          power: reactionPower,
          rule: {
            effectId: "stun-1",
            actionType: "reaction",
            reactionTrigger: {
              id: "damage-1",
              kind: "damaged",
              participantId: "hero-1",
            },
            save: "fortitude",
          },
        }),
        rollD20,
      ),
    ).toThrow("power reaction trigger kind does not match effect");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("preserves the power and use request without mutation", () => {
    const request = useRequest();
    const beforePower = structuredClone(power);
    const beforeRequest = structuredClone(request);

    executePowerSavingThrow(createStartedEncounter(), request, () => 15);

    expect(power).toEqual(beforePower);
    expect(request).toEqual(beforeRequest);
  });
});
