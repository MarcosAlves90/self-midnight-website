import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { getEnhancedTraitRank } from "@/modules/power-uses/domain/enhanced-trait-session";
import { executeSceneVariable, listBasicVariableChoices } from "./execute-scene-variable";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const base = { type: "manage-scene-variable", participantId: "actor", powerId: "pool", expectedVersion: 4 } as const;
function fixture() {
  const f = disarmFixture();
  f.actor.powers = [{ id: "pool", name: "Adaptação", effects: EFFECTS.filter(({ id }) => id === "variavel"), rank: 1,
    modifiers: [], descriptors: ["adaptação"], effectOptions: { variavel: { variableScope: "adaptação-motora" } } }];
  return f;
}

it("pays standard once and projects only predefined paid choices without editing the sheet", () => {
  const { encounter, session, actor } = fixture();
  const result = executeSceneVariable(encounter, session, 4, { ...base, operation: "configure", choices: ["FOR:2"] }, actor);
  expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  expect(getEnhancedTraitRank(result.session, "actor", "ability", "FOR")).toBe(2);
  expect(actor.powers[0].effects[0].id).toBe("variavel");
  expect(session.participants.actor.activeEnhancedTraits).toBeUndefined();
  const reset = executeSceneVariable(result.encounter, result.session, 4, { ...base, operation: "end" }, actor);
  expect(getEnhancedTraitRank(reset.session, "actor", "ability", "FOR")).toBe(0);
  expect(() => executeSceneVariable(reset.encounter, reset.session, 4, { ...base, operation: "configure", choices: ["FOR:1"] }, actor))
    .toThrow(/uma vez/);
});

it("rejects out-of-scope, duplicate, overpriced and PL-unsafe purchases at the trusted boundary", () => {
  const { encounter, session, actor } = fixture();
  for (const choices of [["VIG:1"], ["FOR:1", "FOR:2"], ["AGI:2", "DES:1"]]) {
    expect(() => executeSceneVariable(encounter, session, 4, { ...base, operation: "configure", choices }, actor)).toThrow();
  }
  const sheet = { ...actor, attributes: actor.attributes.map((item) => item.id === "FOR" ? { ...item, value: 14 } : item) };
  expect(() => executeSceneVariable(encounter, session, 4,
    { ...base, operation: "configure", choices: ["FOR:1"] }, sheet)).toThrow(/Nível de Poder/);
  expect(listBasicVariableChoices("adaptação-vital", 1).map(({ id }) => id)).toEqual(["VIG:1", "VIG:2"]);
});

it("maintains the same paid configuration without consuming the next standard action", () => {
  const { encounter, session, actor } = fixture();
  const initial = executeSceneVariable(encounter, session, 4, { ...base, operation: "configure", choices: ["AGI:2"] }, actor);
  let turn = initial.encounter;
  do turn = applyEncounterEvent(turn, { type: "advance-turn" }).state;
  while (turn.round < 2 || turn.activeParticipantId !== "actor");
  const maintained = executeSceneVariable(turn, initial.session, 4, { ...base, operation: "maintain" }, actor);
  expect(maintained.encounter.actionsByParticipant.actor.standard).toBe(1);
  expect(getEnhancedTraitRank(maintained.session, "actor", "ability", "AGI")).toBe(2);
  expect(maintained.session.participants.actor.activeEnhancedTraits?.[0]?.maintainedRound).toBe(2);
});
