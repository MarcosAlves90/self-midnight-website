import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import type { SavingThrowRequest } from "../../combat-resolution";
import { applySessionEvent, createSessionState } from "../../session-state";
import {
  executeSavingThrow,
  type SavingThrowExecutionRequest,
} from "./execute-saving-throw";

const savingThrow: SavingThrowRequest = {
  attackerId: "hero-1",
  targetId: "villain-1",
  effectId: "stun-1",
  save: "fortitude",
  modifiers: [{ label: "Poder", value: 2 }],
  difficulty: { label: "CD", value: 15, kind: "cd" },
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

function executionRequest(
  overrides: Partial<SavingThrowExecutionRequest> = {},
): SavingThrowExecutionRequest {
  return {
    savingThrow,
    actionType: "standard",
    ...overrides,
  };
}

describe("saving throw action execution", () => {
  it.each([
    [15, "resisted"],
    [1, "failed"],
  ] as const)(
    "resolves a %s saving throw and consumes one action",
    (d20, outcome) => {
      const encounter = createStartedEncounter();
      const rollD20 = vi.fn(() => d20);

      const result = executeSavingThrow(encounter, executionRequest(), rollD20);

      expect(result.resolution.outcome).toBe(outcome);
      expect(rollD20).toHaveBeenCalledTimes(1);
      expect(result.encounter.actionsByParticipant["hero-1"]).toEqual({
        standard: 0,
        move: 1,
        free: 1,
      });
    },
  );

  it("consumes the action type explicitly provided by the caller", () => {
    const result = executeSavingThrow(
      createStartedEncounter(),
      executionRequest({ actionType: "free" }),
      () => 15,
    );

    expect(result.encounter.actionsByParticipant["hero-1"]).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
  });

  it("rejects a full action for a dazed participant before changing the budget", () => {
    const encounter = createStartedEncounter();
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
    const before = structuredClone(encounter);

    expect(() =>
      executeSavingThrow(
        encounter,
        executionRequest({ actionType: "full" }),
        () => 15,
        session,
      ),
    ).toThrow("dazed participant cannot take move or full action");
    expect(encounter).toEqual(before);
  });

  it("allows a free action for a dazed participant", () => {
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

    const result = executeSavingThrow(
      createStartedEncounter(),
      executionRequest({ actionType: "free" }),
      () => 15,
      session,
    );

    expect(result.resolution.outcome).toBe("resisted");
  });

  it("allows a mental saving throw for a Paralyzed participant and records its nature", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "paralyzed-1",
        participantId: "hero-1",
        conditionId: "paralyzed",
        label: "Paralyzed",
        components: ["movement"],
      },
    }).state;

    const result = executeSavingThrow(
      createStartedEncounter(),
      executionRequest({ actionNature: "mental" }),
      () => 15,
      session,
    );

    expect(result.action).toMatchObject({ actionNature: "mental" });
    expect(result.request.actionNature).toBe("mental");
  });

  it("rejects a physical saving throw for a Paralyzed participant before rolling", () => {
    const encounter = createStartedEncounter();
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "paralyzed-1",
        participantId: "hero-1",
        conditionId: "paralisado",
        label: "Paralisado",
        components: ["movement"],
      },
    }).state;
    const before = structuredClone(encounter);
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executeSavingThrow(
        encounter,
        executionRequest({ actionNature: "physical" }),
        rollD20,
        session,
      ),
    ).toThrow("paralyzed participant cannot take physical action");
    expect(rollD20).not.toHaveBeenCalled();
    expect(encounter).toEqual(before);
  });

  it("rejects a saving throw by a non-active participant without mutating the encounter", () => {
    const encounter = createStartedEncounter();
    const before = structuredClone(encounter);
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executeSavingThrow(
        encounter,
        executionRequest({
          savingThrow: { ...savingThrow, attackerId: "villain-1" },
        }),
        rollD20,
      ),
    ).toThrow("only the active participant can spend an action");
    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(encounter).toEqual(before);
  });

  it("rejects an invalid saving throw before resolving or consuming an action", () => {
    const encounter = createStartedEncounter();
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executeSavingThrow(
        encounter,
        executionRequest({ savingThrow: { ...savingThrow, effectId: "" } }),
        rollD20,
      ),
    ).toThrow("effect id must not be empty");
    expect(rollD20).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
  });

  it("rejects an invalid action type before rolling", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executeSavingThrow(
        createStartedEncounter(),
        executionRequest({ actionType: "invalid" as "standard" }),
        rollD20,
      ),
    ).toThrow("saving throw action type is invalid");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("executes a contextual reaction outside the active turn without spending a slot", () => {
    const rollD20 = vi.fn(() => 15);

    const result = executeSavingThrow(
      recordReactionTrigger(createStartedEncounter(), {
        id: "attack-1",
        kind: "targeted",
        participantId: "villain-1",
      }),
      executionRequest({
        actionType: "reaction",
        reactionTrigger: {
          id: "attack-1",
          kind: "targeted",
          participantId: "villain-1",
        },
        savingThrow: {
          ...savingThrow,
          attackerId: "villain-1",
          targetId: "hero-1",
        },
      }),
      rollD20,
    );

    expect(result.resolution.outcome).toBe("resisted");
    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "villain-1",
      actionType: "reaction",
      reactionTrigger: {
        id: "attack-1",
        kind: "targeted",
        participantId: "villain-1",
      },
    });
    expect(result.encounter.actionsByParticipant["villain-1"]).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
    expect(rollD20).toHaveBeenCalledTimes(1);
  });

  it("rejects a reaction without a trigger before rolling", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executeSavingThrow(
        createStartedEncounter(),
        executionRequest({ actionType: "reaction" }),
        rollD20,
      ),
    ).toThrow("reaction trigger is required");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects a reaction trigger assigned to another participant before rolling", () => {
    const encounter = createStartedEncounter();
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executeSavingThrow(
        encounter,
        executionRequest({
          actionType: "reaction",
          reactionTrigger: {
            id: "attack-1",
            kind: "targeted",
            participantId: "hero-1",
          } as never,
          savingThrow: {
            ...savingThrow,
            attackerId: "villain-1",
            targetId: "hero-1",
          },
        }),
        rollD20,
      ),
    ).toThrow("reaction trigger participant does not match action participant");
    expect(rollD20).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant["villain-1"]).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
  });

  it("does not consume an exhausted action", () => {
    const encounter = createStartedEncounter();
    const spent = applyEncounterEvent(encounter, {
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    }).state;

    expect(() =>
      executeSavingThrow(spent, executionRequest(), () => 15),
    ).toThrow("standard action has no remaining balance");
    expect(spent.actionsByParticipant["hero-1"].standard).toBe(0);
  });

  it("keeps the input encounter immutable on success", () => {
    const encounter = createStartedEncounter();
    const before = structuredClone(encounter);

    const result = executeSavingThrow(encounter, executionRequest(), () => 15);

    expect(encounter).toEqual(before);
    expect(result.encounter).not.toBe(encounter);
  });
});
