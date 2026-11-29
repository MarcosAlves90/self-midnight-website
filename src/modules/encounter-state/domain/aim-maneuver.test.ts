import { describe, expect, it } from "vitest";
import { applyEncounterEvent, createEncounterState } from "./encounter-state";
import type { EncounterEvent, EncounterState } from "./types";

const alice = { id: "alice", label: "Alice", initiative: 12, tiebreaker: 2 };
const bob = { id: "bob", label: "Bob", initiative: 8, tiebreaker: 2 };
const begin = { type: "begin-aim", participantId: alice.id } as const;
const maintain = { type: "maintain-aim", participantId: alice.id } as const;
const next = { type: "advance-turn" } as const;

function start(): EncounterState {
  return play(
    createEncounterState("aim-encounter"),
    { type: "add-participant", participant: alice },
    { type: "add-participant", participant: bob },
    { type: "start-encounter" },
  );
}

const play = (state: EncounterState, ...events: EncounterEvent[]) =>
  events.reduce((s, event) => applyEncounterEvent(s, event).state, state);

describe("Aim maneuver transitions", () => {
  it("spends one standard action and doesn't mutate the original participant", () => {
    const before = start();
    const after = play(before, begin);
    expect(after.actionsByParticipant.alice).toMatchObject({
      standard: 0,
      move: 1,
    });
    expect(after.participants.alice.aimManeuver).toEqual({ startedRound: 1 });
    expect(before.participants.alice.aimManeuver).toBeUndefined();
    expect(() => play(after, begin)).toThrow(/already aiming/);
    expect(() => play(before, { ...begin, participantId: bob.id })).toThrow(
      /active combatant/,
    );
  });

  it("persists between turns, can be maintained once in the active round, without another cost", () => {
    const before = play(start(), begin, next, next);
    expect(() => play(play(start(), begin, next), maintain)).toThrow(
      /active combatant/,
    );
    const after = play(before, maintain);
    expect(after.participants.alice.aimManeuver).toEqual({
      startedRound: 1,
      maintainedRound: 2,
    });
    expect(after.actionsByParticipant.alice).toMatchObject({
      standard: 1,
      move: 1,
    });
    expect(applyEncounterEvent(after, maintain)).toEqual({
      state: after,
      changed: false,
    });
  });

  it("expires when the next active turn ends without maintaining it", () => {
    expect(
      play(start(), begin, next, next, next).participants.alice.aimManeuver,
    ).toBeUndefined();
  });

  it.each(["move", "free"] as const)(
    "cancels on a different valid %s action",
    (actionType) => {
      const state = play(start(), begin, {
        type: "spend-action",
        actionType,
        participantId: alice.id,
      });
      expect(state.participants.alice.aimManeuver).toBeUndefined();
    },
  );

  it("does not cancel when an attempted action is rejected", () => {
    const state = play(start(), begin);
    expect(() =>
      play(state, {
        type: "spend-action",
        actionType: "standard",
        participantId: alice.id,
      }),
    ).toThrow(/remaining balance/);
    expect(state.participants.alice.aimManeuver).toEqual({ startedRound: 1 });
    expect(
      play(state, next, {
        type: "spend-action",
        actionType: "move",
        participantId: bob.id,
      }).participants.alice.aimManeuver,
    ).toEqual({ startedRound: 1 });
  });

  it("stays deterministic after a serialized checkpoint", () => {
    const checkpoint: EncounterState = JSON.parse(
      JSON.stringify(play(start(), begin, next)),
    );
    expect(play(checkpoint, next, maintain)).toEqual(
      play(start(), begin, next, next, maintain),
    );
  });
});
