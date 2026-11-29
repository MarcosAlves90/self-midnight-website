import { describe, expect, it } from "vitest";
import { applyEncounterEvent, createEncounterState } from "./encounter-state";
import {
  commitEncounterReadyReaction,
  setEncounterReady,
} from "./ready-maneuver";
import type { EncounterEvent, EncounterState } from "./types";

const player = (id: string, initiative: number): EncounterEvent => ({
  type: "add-participant",
  participant: { id, label: id, initiative },
});
const initial = () =>
  [
    player("ready", 20),
    player("other", 15),
    player("trigger", 10),
    { type: "start-encounter" } as const,
  ].reduce(
    (state, event) => applyEncounterEvent(state, event).state,
    createEncounterState("ready-test"),
  );
const declare = (state = initial()) =>
  setEncounterReady(state, "ready", {
    actionKind: "free",
    action: "Avisar o grupo",
    trigger: "A luz apaga",
  });
const next = (state: EncounterState) =>
  applyEncounterEvent(state, { type: "advance-turn" }).state;

describe("Ready initiative (Deluxe Hero's Handbook p. 248)", () => {
  it("repositions the reaction immediately before the trigger without starting a fresh turn", () => {
    const state = next(next(declare()));
    const updated = commitEncounterReadyReaction(state, "ready", "trigger");
    expect(updated.activeParticipantId).toBe("trigger");
    expect(updated.initiativeOrder).toEqual(["other", "ready", "trigger"]);
    expect(updated.actionsByParticipant).toEqual(state.actionsByParticipant);
    expect(updated.participants.ready.readiedAction).toBeUndefined();
    expect(state.participants.ready.readiedAction).toBeDefined();
    expect(() =>
      commitEncounterReadyReaction(updated, "ready", "trigger"),
    ).toThrow();
    expect(next(updated).activeParticipantId).toBe("other");
  });

  it("expires at the start of the next own turn, and cannot use or declare outside its window", () => {
    const state = declare();
    expect(() => declare(next(state))).toThrow();
    expect(() =>
      commitEncounterReadyReaction(state, "ready", "ready"),
    ).toThrow();
    expect(() =>
      commitEncounterReadyReaction(next(state), "ready", "trigger"),
    ).toThrow();
    const beforeStart = next(next(state));
    expect(beforeStart.participants.ready.readiedAction).toBeDefined();
    const expired = next(beforeStart);
    expect(expired.round).toBe(2);
    expect(expired.participants.ready.readiedAction).toBeUndefined();
  });
});
