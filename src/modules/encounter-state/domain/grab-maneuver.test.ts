import { describe, expect, it } from "vitest";
import { applyEncounterEvent, createEncounterState } from "./encounter-state";
import {
  changeEncounterGrabHold,
  findEncounterGrabHold,
  getEncounterGrabDefense,
  projectEncounterGrabConditions,
  type EncounterGrabHold,
} from "./grab-maneuver";
import type { EncounterEvent } from "./types";

const events: EncounterEvent[] = [
  ...[
    { id: "holder", label: "Holder", initiative: 15 },
    { id: "target", label: "Target", initiative: 10 },
    { id: "second", label: "Second", initiative: 5 },
  ].map((participant) => ({ type: "add-participant" as const, participant })),
  { type: "start-encounter" },
];
const start = () =>
  events.reduce(
    (state, event) => applyEncounterEvent(state, event).state,
    createEncounterState("grab-encounter"),
  );
const grab: EncounterGrabHold = {
  targetId: "target",
  startedRound: 1,
  maintainedRound: 1,
  degree: 1,
  rank: 3,
  improvedGrab: false,
  improvedHold: false,
};
const advance = (state: ReturnType<typeof start>) =>
  applyEncounterEvent(state, { type: "advance-turn" }).state;

describe("encounter grab relation", () => {
  it("projects restraint and its holder's penalties without mutating the original", () => {
    const initial = start();
    const state = changeEncounterGrabHold(initial, "holder", grab);
    expect(findEncounterGrabHold(initial, "holder")).toBeUndefined();
    expect(findEncounterGrabHold(state, "holder")).toEqual(grab);
    expect(getEncounterGrabDefense(state, "target")).toBe("vulnerable");
    expect(projectEncounterGrabConditions(state, "holder")).toEqual(
      new Set(["vulnerable", "hindered"]),
    );
  });

  it("keeps another holder's restraint after releasing a stronger hold", () => {
    const first = changeEncounterGrabHold(start(), "holder", grab);
    const both = changeEncounterGrabHold(first, "second", {
      ...grab,
      degree: 2,
      improvedGrab: true,
    });
    expect(getEncounterGrabDefense(both, "target")).toBe("defenseless");
    expect(projectEncounterGrabConditions(both, "second")).toEqual(
      new Set(["hindered"]),
    );
    const after = changeEncounterGrabHold(both, "second", null);
    expect(getEncounterGrabDefense(after, "target")).toBe("vulnerable");
  });

  it("expires a hold at the end of the holder's following turn unless maintained", () => {
    const first = changeEncounterGrabHold(start(), "holder", grab);
    const newRound = advance(advance(advance(first)));
    expect(newRound.round).toBe(2);
    expect(findEncounterGrabHold(newRound, "holder")).toEqual(grab);
    expect(findEncounterGrabHold(advance(newRound), "holder")).toBeUndefined();
    const maintained = changeEncounterGrabHold(newRound, "holder", {
      ...grab,
      maintainedRound: 2,
    });
    expect(findEncounterGrabHold(advance(maintained), "holder")).toBeDefined();
  });

  it("rejects self-targets, missing targets and timestamps from future rounds", () => {
    const state = start();
    for (const change of [
      { targetId: "holder" },
      { targetId: "missing" },
      { targetId: "__proto__" },
      { maintainedRound: 2 },
    ]) {
      expect(() =>
        changeEncounterGrabHold(state, "holder", { ...grab, ...change }),
      ).toThrow(/grab hold is invalid/);
    }
  });
});
