import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  getEncounterReactionDispatchId,
  getEncounterReactionDispatchExecutionId,
  type EncounterReactionDispatch,
  type EncounterState,
} from "../../encounter-state";
import type { Effect, Power } from "../../powers";
import {
  executeReactionDispatch,
  type ReactionDispatchExecutionRequest,
} from "./execute-reaction-dispatch";

const trigger = {
  id: "attack-1",
  kind: "attacked",
  participantId: "hero-1",
  sourceParticipantId: "villain-1",
};

const effect: Effect = {
  id: "stun-1",
  name: "Atordoar",
  baseCost: 1,
  description: "Uma reação de controle",
  category: "controle",
  action: "reacao",
  range: "perto",
  duration: "instantaneo",
};

const power: Power = {
  id: "power-1",
  name: "Resposta mental",
  effects: [effect],
  rank: 5,
  descriptors: ["mental"],
  modifiers: [],
  effectOptions: {
    "stun-1": {
      reactionTrigger: {
        kind: "attacked",
        description: "quando o usuário é atacado",
      },
    },
  },
};

const dispatch: EncounterReactionDispatch = {
  id: getEncounterReactionDispatchId(trigger.id, "hero-1", power.id, effect.id),
  triggerId: trigger.id,
  actorId: "hero-1",
  powerId: power.id,
  effectId: effect.id,
  status: "pending",
};

function apply(
  state: EncounterState,
  event: Parameters<typeof applyEncounterEvent>[1],
) {
  return applyEncounterEvent(state, event).state;
}

function claimedEncounter(): EncounterState {
  let state = createEncounterState("encounter-1");
  state = apply(state, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  });
  state = apply(state, {
    type: "add-participant",
    participant: { id: "villain-1", label: "Vilão", initiative: 5 },
  });
  state = apply(state, { type: "start-encounter" });
  state = apply(state, { type: "record-reaction-trigger", trigger });
  state = apply(state, {
    type: "record-reaction-dispatches",
    dispatches: [dispatch],
  });
  return apply(state, {
    type: "claim-reaction-dispatches",
    claims: [
      { dispatchId: dispatch.id, actorId: "hero-1", claimId: "worker-1" },
    ],
  });
}

function request(
  overrides: Partial<ReactionDispatchExecutionRequest> = {},
): ReactionDispatchExecutionRequest {
  return {
    dispatchId: dispatch.id,
    actorId: "hero-1",
    claimId: "worker-1",
    authorization: { authorizedActorIds: ["hero-1"] },
    use: {
      kind: "saving-throw",
      power,
      actorId: "hero-1",
      targetId: "villain-1",
      rule: {
        effectId: effect.id,
        actionType: "reaction",
        save: "fortitude",
        reactionTrigger: trigger,
      },
      modifiers: [],
      difficulty: { label: "CD", value: 15, kind: "cd" },
    },
    ...overrides,
  };
}

describe("reaction dispatch execution", () => {
  it("executes an authorized claimed Reaction and completes its dispatch", () => {
    const rollD20 = vi.fn(() => 10);

    const result = executeReactionDispatch(
      claimedEncounter(),
      request(),
      rollD20,
    );

    expect(result.status).toBe("completed");
    if (result.status !== "completed") return;
    expect(result.result.kind).toBe("saving-throw");
    expect(result.result.execution.resolution.outcome).toBe("failed");
    expect(result.execution).toEqual({
      dispatchId: dispatch.id,
      executionId: getEncounterReactionDispatchExecutionId(
        dispatch.id,
        "worker-1",
      ),
      claimId: "worker-1",
      outcome: "succeeded",
      kind: "saving-throw",
      powerId: power.id,
      effectId: effect.id,
      resolutionOutcome: "failed",
    });
    expect(result.state.reactionDispatchesById?.[dispatch.id]).toEqual({
      ...dispatch,
      status: "completed",
      claimId: "worker-1",
      execution: result.execution,
    });
    expect(rollD20).toHaveBeenCalledTimes(1);
  });

  it("rejects unauthorized and cross-wired requests before rolling", () => {
    const unauthorizedRoll = vi.fn(() => 10);
    expect(() =>
      executeReactionDispatch(
        claimedEncounter(),
        request({
          authorization: { authorizedActorIds: ["villain-1"] },
        }),
        unauthorizedRoll,
      ),
    ).toThrow("reaction dispatch actor is not authorized");
    expect(unauthorizedRoll).not.toHaveBeenCalled();

    const mismatchedRoll = vi.fn(() => 10);
    expect(() =>
      executeReactionDispatch(
        claimedEncounter(),
        request({
          use: {
            kind: "saving-throw",
            power: { ...power, id: "other-power" },
            actorId: "hero-1",
            targetId: "villain-1",
            rule: {
              effectId: effect.id,
              actionType: "reaction",
              save: "fortitude",
              reactionTrigger: trigger,
            },
            modifiers: [],
            difficulty: { label: "CD", value: 15, kind: "cd" },
          },
        }),
        mismatchedRoll,
      ),
    ).toThrow("reaction dispatch power does not match power use");
    expect(mismatchedRoll).not.toHaveBeenCalled();

    const baseUse = request().use;
    if (baseUse.kind !== "saving-throw") throw new Error("unexpected test use");
    const crossWiredRequests = [
      {
        message: "reaction dispatch actor does not match power use",
        use: { ...baseUse, actorId: "villain-1" },
      },
      {
        message: "reaction dispatch effect does not match power use",
        use: {
          ...baseUse,
          rule: { ...baseUse.rule, effectId: "other-effect" },
        },
      },
      {
        message: "reaction dispatch trigger does not match power use",
        use: {
          ...baseUse,
          rule: {
            ...baseUse.rule,
            reactionTrigger: { ...trigger, id: "other-trigger" },
          },
        },
      },
    ] as const;

    for (const crossWired of crossWiredRequests) {
      const rollD20 = vi.fn(() => 10);
      expect(() =>
        executeReactionDispatch(
          claimedEncounter(),
          request({ use: crossWired.use }),
          rollD20,
        ),
      ).toThrow(crossWired.message);
      expect(rollD20).not.toHaveBeenCalled();
    }
  });

  it("reports executor failures and releases the active claim", () => {
    const rollD20 = vi.fn(() => {
      throw new Error("roller failed");
    });

    const result = executeReactionDispatch(
      claimedEncounter(),
      request(),
      rollD20,
    );

    expect(result).toEqual({
      status: "failed",
      error: { message: "roller failed" },
      execution: {
        dispatchId: dispatch.id,
        executionId: getEncounterReactionDispatchExecutionId(
          dispatch.id,
          "worker-1",
        ),
        claimId: "worker-1",
        outcome: "failed",
        message: "roller failed",
      },
      state: expect.objectContaining({
        reactionDispatchesById: {
          [dispatch.id]: {
            ...dispatch,
            status: "pending",
            execution: {
              dispatchId: dispatch.id,
              executionId: getEncounterReactionDispatchExecutionId(
                dispatch.id,
                "worker-1",
              ),
              claimId: "worker-1",
              outcome: "failed",
              message: "roller failed",
            },
          },
        },
      }),
      dispatch: {
        ...dispatch,
        status: "claimed",
        claimId: "worker-1",
      },
    });
  });

  it("replays a persisted success without invoking the roller again", () => {
    const first = executeReactionDispatch(
      claimedEncounter(),
      request(),
      () => 10,
    );
    if (first.status !== "completed") throw new Error("unexpected test result");

    const retryRoll = vi.fn(() => 1);
    const replay = executeReactionDispatch(first.state, request(), retryRoll);

    expect(replay.status).toBe("replayed");
    if (replay.status !== "replayed") return;
    expect(replay.execution).toEqual(first.execution);
    expect(retryRoll).not.toHaveBeenCalled();
  });
});
