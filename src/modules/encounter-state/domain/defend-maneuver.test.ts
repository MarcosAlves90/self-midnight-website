import { describe, expect, it } from "vitest";
import { applyEncounterEvent, createEncounterState } from "./encounter-state";

function started() {
  let state = createEncounterState("defend");
  for (const [id, initiative] of [["actor", 20], ["opponent", 10]] as const)
    state = applyEncounterEvent(state, { type: "add-participant", participant: { id, label: id, initiative } }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

describe("Defend combat maneuver", () => {
  it.each(["advance-turn", "delay-turn"] as const)("persists across the opponent's turn and expires on %s back to the defender", (type) => {
    const before = started();
    const defended = applyEncounterEvent(before, { type: "begin-defend", participantId: "actor" }).state;
    expect(before.participants.actor.defending).toBeUndefined();
    expect(defended.participants.actor.defending).toBe(true);
    expect(defended.actionsByParticipant.actor.standard).toBe(0);
    expect(() => applyEncounterEvent(defended, { type: "begin-defend", participantId: "actor" })).toThrow();
    const other = applyEncounterEvent(defended, { type: "advance-turn" }).state;
    expect(other.activeParticipantId).toBe("opponent");
    expect(other.participants.actor.defending).toBe(true);
    const resumed = applyEncounterEvent(other,
      type === "advance-turn" ? { type } : { type, participantId: "opponent" }).state;
    expect(resumed.activeParticipantId).toBe("actor");
    expect(resumed.participants.actor.defending).toBeUndefined();
  });

  it("rejects the participant waiting for their turn", () => {
    expect(() => applyEncounterEvent(started(),
      { type: "begin-defend", participantId: "opponent" })).toThrow();
  });
});
