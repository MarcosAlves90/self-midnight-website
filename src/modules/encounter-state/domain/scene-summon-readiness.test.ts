import { expect, it } from "vitest";
import { applyEncounterEvent, createEncounterState } from "./encounter-state";

it("skips a newly summoned character in current initiative and allows its next-round turn", () => {
  let state = createEncounterState("fixture");
  for (const [id, initiative] of [["caster", 20], ["summoned", 15], ["other", 10]] as const) {
    state = applyEncounterEvent(state, { type: "add-participant", participant: { id, label: id, initiative } }).state;
  }
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  state = { ...state, pendingSceneSummonsById: { summoned: state.round } };
  expect(() => applyEncounterEvent(state, { type: "spend-action", participantId: "summoned", actionType: "standard" }))
    .toThrow(/próxima rodada/);
  const afterDelay = applyEncounterEvent(state, { type: "delay-turn", participantId: "caster" }).state;
  expect(afterDelay.activeParticipantId).toBe("other");
  const afterCaster = applyEncounterEvent(state, { type: "advance-turn" }).state;
  expect(afterCaster.activeParticipantId).toBe("other");
  const secondRound = applyEncounterEvent(afterCaster, { type: "advance-turn" }).state;
  expect(secondRound.round).toBe(state.round + 1);
  expect(secondRound.pendingSceneSummonsById).toBeUndefined();
  const turn = applyEncounterEvent(secondRound, { type: "advance-turn" }).state;
  expect(turn.activeParticipantId).toBe("summoned");
});
