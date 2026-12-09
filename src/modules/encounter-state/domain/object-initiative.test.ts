import { describe, expect, it } from "vitest";
import { applyEncounterEvent, assertEncounterTeamAttackAllowed, createEncounterState } from "./encounter-state";

function battle() {
  let state = createEncounterState("objects-on-map");
  for (const [id, initiative, isObject] of [
    ["pillar", 30, true], ["hero", 24, false], ["crate", 20, true],
    ["construct", 15, false], ["door", 4, true],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, initiative, label: id, ...(isObject ? { kind: "object" as const } : {}),
        position: { x: initiative, y: 0 } },
    }).state;
  }
  return state;
}

describe("initiative and inanimate map objects", () => {
  it("starts on the first combatant and skips every object within and across rounds", () => {
    const initial = battle();
    const first = applyEncounterEvent(initial, { type: "start-encounter" }).state;
    expect(first.activeParticipantId).toBe("hero");
    expect(first.actionsByParticipant.pillar).toEqual({ standard: 0, move: 0, free: 0 });
    const second = applyEncounterEvent(first, { type: "advance-turn" }).state;
    expect(second).toMatchObject({ round: 1, activeParticipantId: "construct" });
    const nextRound = applyEncounterEvent(second, { type: "advance-turn" }).state;
    expect(nextRound).toMatchObject({ round: 2, activeParticipantId: "hero" });
    expect(nextRound.participants.crate).toMatchObject({ kind: "object", position: { x: 20, y: 0 } });
  });

  it("lets a saved encounter already paused on an object's old turn advance without a migration", () => {
    const first = applyEncounterEvent(battle(), { type: "start-encounter" }).state;
    const old = { ...first, activeParticipantId: "door", actionsByParticipant: {
      ...first.actionsByParticipant, door: { standard: 1, move: 1, free: 1 },
    } };
    expect(applyEncounterEvent(old, { type: "advance-turn" }).state)
      .toMatchObject({ round: 2, activeParticipantId: "hero" });
  });

  it("denies legacy object action budgets and delay entries without blocking a legitimate advance", () => {
    const started = applyEncounterEvent(battle(), { type: "start-encounter" }).state;
    const legacy = { ...started, activeParticipantId: "crate", actionsByParticipant: {
      ...started.actionsByParticipant, crate: { standard: 1, move: 1, free: 1 },
    } };
    expect(() => applyEncounterEvent(legacy, {
      type: "spend-action", participantId: "crate", actionType: "standard",
    })).toThrow(/object/);
    expect(() => applyEncounterEvent(legacy, {
      type: "delay-turn", participantId: "crate",
    })).toThrow(/object/);
    expect(() => applyEncounterEvent({ ...legacy, surpriseRound: { actingIds: ["crate"] } }, {
      type: "convert-action", participantId: "crate", from: "standard", to: "move",
    })).toThrow(/object/);
    const after = applyEncounterEvent(legacy, { type: "advance-turn" }).state;
    const delayed = { ...after, delayedTurnsByParticipant: {
      crate: { round: 1, initiativeIndex: after.initiativeOrder.indexOf("crate") },
    } };
    expect(() => assertEncounterTeamAttackAllowed(delayed, ["crate", "construct"])).toThrow(/object/);
  });

  it("rejects a fight with only scenery", () => {
    const map = applyEncounterEvent(createEncounterState("scenery"), {
      type: "add-participant", participant: { id: "door", initiative: 20, label: "Door", kind: "object" },
    }).state;
    expect(() => applyEncounterEvent(map, { type: "start-encounter" })).toThrow(/combatants/);
  });
});
