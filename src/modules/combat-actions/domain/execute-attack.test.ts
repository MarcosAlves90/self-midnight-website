import { describe, expect, it, vi } from "vitest";

import {
  ATTACKED_REACTION_TRIGGER_KIND,
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import type { AttackRequest } from "../../combat-resolution";
import { applySessionEvent, createSessionState } from "../../session-state";
import { executeAttack, type AttackExecutionRequest } from "./execute-attack";

const attack: AttackRequest = {
  attackerId: "hero-1",
  targetId: "villain-1",
  effectId: "strike-1",
  modifiers: [{ label: "Ataque", value: 2 }],
  targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
};

const defenselessAttack: AttackRequest = {
  ...attack,
  targetDefense: {
    label: "Esquiva",
    value: 0,
    kind: "defesa",
    defenseless: true,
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

function createSessionWithAidModifier(targetId: string) {
  let state = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
  }).state;
  return applySessionEvent(state, {
    type: "apply-temporary-modifier",
    modifier: {
      id: "aid:hero-1:" + targetId + ":1",
      participantId: "hero-1",
      label: "Auxílio",
      value: 2,
      appliesTo: ["ataque"],
      appliesToDescriptors: [targetId],
      consumption: "next-applicable-check",
      source: "aid",
    },
  }).state;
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
  overrides: Partial<AttackExecutionRequest> = {},
): AttackExecutionRequest {
  return {
    attack,
    actionType: "standard",
    ...overrides,
  };
}

describe("attack action execution", () => {
  it.each([
    [19, 21, "hit", true],
    [19, 22, "miss", false],
    [20, 23, "hit", false],
    [18, 21, "miss", false],
    [18, 20, "hit", false],
  ] as const)("distinguishes a widened threat from automatic hits (%s vs %s)", (die, defense, outcome, critical) => {
    const result = executeAttack(createStartedEncounter(), executionRequest({
      attack: {
        ...attack,
        criticalThreatMinimum: 19,
        targetDefense: { ...attack.targetDefense, value: defense },
      },
    }), () => die);
    expect(result.resolution.outcome).toBe(outcome);
    expect(result.criticalHit).toBe(critical);
  });

  it.each([
    [["hero-1"], false],
    [["hero-1", "villain-1"], true],
    [["villain-1"], true],
  ] as const)("separates a natural 20 hit from critical eligibility for %j", (minionParticipantIds, criticalHit) => {
    const encounter = { ...createStartedEncounter(), minionParticipantIds };
    const die = vi.fn(() => 20);
    const result = executeAttack(encounter, executionRequest(), die);
    expect(result.resolution.outcome).toBe("hit");
    expect(result.criticalHit).toBe(criticalHit);
    expect(die).toHaveBeenCalledTimes(1);
  });

  it("uses routine at the exact threshold without a die or natural critical", () => {
    const die = vi.fn(() => 20);
    const state = { ...createStartedEncounter(), minionParticipantIds: ["villain-1"] };
    const request = (value: number) => executionRequest({
      attack: { ...attack, attackRollSource: "minion-routine", targetDefense: { ...attack.targetDefense, value } },
    });
    expect(executeAttack(state, request(12), die)).toMatchObject({
      criticalHit: false, resolution: { outcome: "hit", check: { total: 12, naturalResult: "none" } },
    });
    expect(executeAttack(state, request(13), die).resolution.outcome).toBe("miss");
    expect(die).not.toHaveBeenCalled();
  });

  it("refuses a routine request on an ordinary target or by a minion before rolling", () => {
    const die = vi.fn(() => 20);
    const request = executionRequest({ attack: { ...attack, attackRollSource: "minion-routine" } });
    for (const minionParticipantIds of [[], ["hero-1", "villain-1"]]) {
      expect(() => executeAttack({ ...createStartedEncounter(), minionParticipantIds }, request, die))
        .toThrow(/rotina/);
    }
    expect(die).not.toHaveBeenCalled();
  });

  it("rejects a threat range beyond the Handbook limit before rolling", () => {
    const roll = vi.fn(() => 15);
    expect(() => executeAttack(createStartedEncounter(), executionRequest({
      attack: { ...attack, criticalThreatMinimum: 15 },
    }), roll)).toThrow(/critical threat range/);
    expect(roll).not.toHaveBeenCalled();
  });

  it.each([
    [15, "hit"],
    [1, "miss"],
  ] as const)(
    "resolves a %s attack and consumes one declared action",
    (d20, outcome) => {
      const encounter = createStartedEncounter();
      const rollD20 = vi.fn(() => d20);

      const result = executeAttack(encounter, executionRequest(), rollD20);

      expect(result.resolution.outcome).toBe(outcome);
      expect(rollD20).toHaveBeenCalledTimes(1);
      expect(result.encounter.actionsByParticipant["hero-1"]).toEqual({
        standard: 0,
        move: 1,
        free: 1,
      });
    },
  );

  it.each([15, 1])(
    "records an attacked occurrence for the target before resolving the attack (%s)",
    (d20) => {
      const encounter = createStartedEncounter();
      const result = executeAttack(
        encounter,
        executionRequest({ reactionTriggerId: "attack-1" }),
        () => d20,
      );

      expect(result.emittedReactionTrigger).toEqual({
        id: "attack-1",
        kind: ATTACKED_REACTION_TRIGGER_KIND,
        participantId: "villain-1",
        sourceParticipantId: "hero-1",
      });
      expect(result.encounter.reactionTriggersById).toEqual({
        "attack-1": {
          id: "attack-1",
          kind: "attacked",
          participantId: "villain-1",
          sourceParticipantId: "hero-1",
        },
      });
    },
  );

  it("lets a reaction reference the occurrence produced by an attack", () => {
    const attackResult = executeAttack(
      createStartedEncounter(),
      executionRequest({ reactionTriggerId: "attack-1" }),
      () => 15,
    );

    const reactionResult = executeAttack(
      attackResult.encounter,
      {
        attack: {
          ...attack,
          attackerId: "villain-1",
          targetId: "hero-1",
        },
        actionType: "reaction",
        reactionTrigger: {
          id: "attack-1",
          kind: "attacked",
          participantId: "villain-1",
        },
      },
      () => 15,
    );

    expect(reactionResult.resolution.outcome).toBe("hit");
    expect(reactionResult.encounter.reactionTriggersById).toEqual(
      attackResult.encounter.reactionTriggersById,
    );
  });

  it("rejects a duplicate emitted occurrence before rolling", () => {
    const encounter = recordReactionTrigger(createStartedEncounter(), {
      id: "attack-1",
      kind: "attacked",
      participantId: "villain-1",
    });
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executeAttack(
        encounter,
        executionRequest({ reactionTriggerId: "attack-1" }),
        rollD20,
      ),
    ).toThrow("reaction trigger id is already recorded");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects an empty emitted occurrence id before rolling", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executeAttack(
        createStartedEncounter(),
        executionRequest({ reactionTriggerId: "  " }),
        rollD20,
      ),
    ).toThrow("attack reaction trigger id must not be empty");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("consumes the action type explicitly provided by the caller", () => {
    const result = executeAttack(
      createStartedEncounter(),
      executionRequest({ actionType: "move" }),
      () => 15,
    );

    expect(result.encounter.actionsByParticipant["hero-1"]).toEqual({
      standard: 1,
      move: 0,
      free: 1,
    });
  });

  it("rejects a move action for a dazed participant before changing the budget", () => {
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
      executeAttack(
        encounter,
        executionRequest({ actionType: "move" }),
        () => 15,
        session,
      ),
    ).toThrow("dazed participant cannot take move or full action");
    expect(encounter).toEqual(before);
  });

  it("allows a standard action for a dazed participant", () => {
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

    const result = executeAttack(
      createStartedEncounter(),
      executionRequest(),
      () => 15,
      session,
    );

    expect(result.resolution.outcome).toBe("hit");
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
  });

  it("rejects a physical attack for a Paralyzed participant before rolling", () => {
    const encounter = createStartedEncounter();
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
    const before = structuredClone(encounter);
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executeAttack(
        encounter,
        executionRequest({ actionNature: "physical" }),
        rollD20,
        session,
      ),
    ).toThrow("paralyzed participant cannot take physical action");
    expect(rollD20).not.toHaveBeenCalled();
    expect(encounter).toEqual(before);
  });

  it("propagates a mental action classification to the consumed attack event", () => {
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

    const result = executeAttack(
      createStartedEncounter(),
      executionRequest({ actionNature: "mental" }),
      () => 15,
      session,
    );

    expect(result.action).toMatchObject({ actionNature: "mental" });
    expect(result.request.actionNature).toBe("mental");
  });

  it("rejects an attack by a non-active participant without rolling or mutating the encounter", () => {
    const encounter = createStartedEncounter();
    const before = structuredClone(encounter);
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executeAttack(
        encounter,
        executionRequest({
          attack: { ...attack, attackerId: "villain-1" },
        }),
        rollD20,
      ),
    ).toThrow("only the active participant can spend an action");
    expect(rollD20).not.toHaveBeenCalled();
    expect(encounter).toEqual(before);
  });

  it("rejects an invalid attack before resolving or consuming an action", () => {
    const encounter = createStartedEncounter();
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executeAttack(
        encounter,
        executionRequest({ attack: { ...attack, effectId: "" } }),
        rollD20,
      ),
    ).toThrow("effect id must not be empty");
    expect(rollD20).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
  });

  it("rejects an invalid action type before rolling", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executeAttack(
        createStartedEncounter(),
        executionRequest({ actionType: "invalid" as "standard" }),
        rollD20,
      ),
    ).toThrow("attack action type is invalid");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("executes a contextual reaction outside the active turn without spending a slot", () => {
    const rollD20 = vi.fn(() => 15);

    const result = executeAttack(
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
        attack: {
          ...attack,
          attackerId: "villain-1",
          targetId: "hero-1",
        },
      }),
      rollD20,
    );

    expect(result.resolution.outcome).toBe("hit");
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
      executeAttack(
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
      executeAttack(
        encounter,
        executionRequest({
          actionType: "reaction",
          reactionTrigger: {
            id: "attack-1",
            kind: "targeted",
            participantId: "hero-1",
          } as never,
          attack: {
            ...attack,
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

    expect(() => executeAttack(spent, executionRequest(), () => 15)).toThrow(
      "standard action has no remaining balance",
    );
    expect(spent.actionsByParticipant["hero-1"].standard).toBe(0);
  });

  it("keeps the input encounter immutable on success", () => {
    const encounter = createStartedEncounter();
    const before = structuredClone(encounter);

    const result = executeAttack(encounter, executionRequest(), () => 15);

    expect(encounter).toEqual(before);
    expect(result.encounter).not.toBe(encounter);
  });

  it("executes a routine attack against a defenseless target without rolling", () => {
    const encounter = createStartedEncounter();
    const rollD20 = vi.fn(() => 1);

    const result = executeAttack(
      encounter,
      {
        attack: defenselessAttack,
        actionType: "standard",
        defenselessMode: "routine",
      },
      rollD20,
    );

    expect(rollD20).not.toHaveBeenCalled();
    expect(result.resolution.check.request.d20).toBe(10);
    expect(result.defenseless).toMatchObject({
      mode: "routine",
      criticalHit: false,
    });
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
  });

  it("marks the default normal attack against a defenseless target as critical", () => {
    const result = executeAttack(
      createStartedEncounter(),
      { attack: defenselessAttack, actionType: "standard" },
      () => 10,
    );

    expect(result.resolution.outcome).toBe("hit");
    expect(result.defenseless?.criticalHit).toBe(true);
    expect(result.criticalHit).toBe(true);
  });

  it("confirms natural twenty as critical only when the total reaches defense", () => {
    const confirmed = executeAttack(
      createStartedEncounter(),
      executionRequest({
        attack: {
          ...attack,
          targetDefense: { label: "Esquiva", value: 22, kind: "defesa" },
        },
      }),
      () => 20,
    );
    const threatOnly = executeAttack(
      createStartedEncounter(),
      executionRequest({
        attack: {
          ...attack,
          targetDefense: { label: "Esquiva", value: 30, kind: "defesa" },
        },
      }),
      () => 20,
    );

    expect(confirmed.resolution.outcome).toBe("hit");
    expect(confirmed.criticalHit).toBe(true);
    expect(threatOnly.resolution.outcome).toBe("hit");
    expect(threatOnly.criticalHit).toBe(false);
  });

  it("rejects routine mode for a target without the defenseless marker", () => {
    const encounter = createStartedEncounter();
    const rollD20 = vi.fn(() => 10);

    expect(() =>
      executeAttack(
        encounter,
        {
          attack,
          actionType: "standard",
          defenselessMode: "routine",
        },
        rollD20,
      ),
    ).toThrow("defenseless target");
    expect(rollD20).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
  });

  it("applies and consumes an Aid bonus on the matching target attack", () => {
    const result = executeAttack(
      createStartedEncounter(),
      executionRequest(),
      () => 12,
      createSessionWithAidModifier("villain-1"),
    );

    expect(result.resolution.outcome).toBe("hit");
    expect(result.resolution.check.request.modifiers).toEqual([
      { label: "Ataque", value: 2 },
      { label: "Auxílio", value: 2 },
    ]);
    expect(result.session?.participants["hero-1"].temporaryModifiers).toEqual(
      [],
    );
    expect(result.sessionEvents).toEqual([
      {
        type: "remove-temporary-modifier",
        participantId: "hero-1",
        modifierId: "aid:hero-1:villain-1:1",
      },
    ]);
  });

  it("does not consume an Aid bonus scoped to another target", () => {
    const result = executeAttack(
      createStartedEncounter(),
      executionRequest(),
      () => 12,
      createSessionWithAidModifier("villain-2"),
    );

    expect(result.resolution.outcome).toBe("miss");
    expect(result.resolution.check.request.modifiers).toEqual([
      { label: "Ataque", value: 2 },
    ]);
    expect(result.session?.participants["hero-1"].temporaryModifiers).toEqual([
      expect.objectContaining({
        id: "aid:hero-1:villain-2:1",
      }),
    ]);
    expect(result.sessionEvents).toEqual([]);
  });
});
