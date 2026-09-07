import { describe, expect, it } from "vitest";

import { applyEncounterEvent, createEncounterState } from "./encounter-state";
import type { EncounterEvent, EncounterState } from "./types";

function apply(state: EncounterState, event: EncounterEvent): EncounterState {
  return applyEncounterEvent(state, event).state;
}

function startedEncounter(): EncounterState {
  let state = createEncounterState("encounter-1");
  state = apply(state, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói 1", initiative: 10 },
  });
  state = apply(state, {
    type: "add-participant",
    participant: { id: "hero-2", label: "Herói 2", initiative: 5 },
  });
  state = apply(state, {
    type: "add-participant",
    participant: { id: "villain-1", label: "Vilão", initiative: 1 },
  });
  return apply(state, { type: "start-encounter" });
}

describe("Team Attack delay state", () => {
  it("records Delay without consuming an action and advances to the next participant", () => {
    const encounter = startedEncounter();

    const delayed = apply(encounter, {
      type: "delay-turn",
      participantId: "hero-1",
    });

    expect(delayed.activeParticipantId).toBe("hero-2");
    expect(delayed.round).toBe(1);
    expect(delayed.actionsByParticipant["hero-1"]).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
    expect(delayed.delayedTurnsByParticipant).toEqual({
      "hero-1": { round: 1, initiativeIndex: 0 },
    });
  });

  it("rejects Delay after a standard or move action", () => {
    const encounter = startedEncounter();
    const spentStandard = apply(encounter, {
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    const spentMove = apply(encounter, {
      type: "spend-action",
      participantId: "hero-1",
      actionType: "move",
    });

    expect(() =>
      apply(spentStandard, { type: "delay-turn", participantId: "hero-1" }),
    ).toThrow("cannot delay after taking an action");
    expect(() =>
      apply(spentMove, { type: "delay-turn", participantId: "hero-1" }),
    ).toThrow("cannot delay after taking an action");
  });

  it("consumes one standard action for every coordinated attacker and clears their Delay markers", () => {
    const delayed = apply(startedEncounter(), {
      type: "delay-turn",
      participantId: "hero-1",
    });

    const consumed = apply(delayed, {
      type: "spend-team-attack",
      participantIds: ["hero-1", "hero-2"],
      actionType: "standard",
    });

    expect(consumed.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(consumed.actionsByParticipant["hero-2"].standard).toBe(0);
    expect(consumed.delayedTurnsByParticipant).toBeUndefined();
    expect(consumed.activeParticipantId).toBe("hero-2");
  });

  it.each([
    "team attack participant must have delayed",
    "team attack active participant must be the slowest",
    "standard action has no remaining balance",
  ])(
    "rejects an invalid atomic Team Attack without partial mutation (%s)",
    (message) => {
      const encounter = startedEncounter();
      const delayed = apply(encounter, {
        type: "delay-turn",
        participantId: "hero-1",
      });
      const before = structuredClone(delayed);

      if (message.includes("slowest")) {
        expect(() =>
          apply(delayed, {
            type: "spend-team-attack",
            participantIds: ["hero-2", "villain-1"],
            actionType: "standard",
          }),
        ).toThrow(message);
      } else if (message.includes("balance")) {
        const spent = apply(delayed, {
          type: "spend-action",
          participantId: "hero-2",
          actionType: "standard",
        });
        expect(() =>
          apply(spent, {
            type: "spend-team-attack",
            participantIds: ["hero-1", "hero-2"],
            actionType: "standard",
          }),
        ).toThrow(message);
      } else {
        const withoutDelay = {
          ...delayed,
          delayedTurnsByParticipant: undefined,
        };
        expect(() =>
          apply(withoutDelay, {
            type: "spend-team-attack",
            participantIds: ["hero-1", "hero-2"],
            actionType: "standard",
          }),
        ).toThrow(message);
      }

      expect(delayed).toEqual(before);
    },
  );

  it("expires an unused Delay when the initiative reaches the next round", () => {
    const delayed = apply(startedEncounter(), {
      type: "delay-turn",
      participantId: "hero-1",
    });
    const villainTurn = apply(delayed, { type: "advance-turn" });
    const nextRound = apply(villainTurn, { type: "advance-turn" });

    expect(nextRound.round).toBe(2);
    expect(nextRound.activeParticipantId).toBe("hero-1");
    expect(nextRound.delayedTurnsByParticipant).toBeUndefined();
    expect(nextRound.actionsByParticipant["hero-1"]).toEqual({
      standard: 1,
      move: 1,
      free: 1,
    });
  });
});
