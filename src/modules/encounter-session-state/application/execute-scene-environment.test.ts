import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { applySessionEvent } from "@/modules/session-state";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { executeSceneEnvironment, getEnvironmentSpeedReduction, projectEnvironmentAt, reconcileSceneEnvironmentFields } from "./execute-scene-environment";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const base = { type: "manage-scene-environment", participantId: "actor", powerId: "weather", expectedVersion: 4 } as const;
const begin = { ...base, operation: "activate" } as const;
function scene() {
  const result = disarmFixture();
  result.actor.powers = [{ id: "weather", name: "Campo de vento", rank: 1, descriptors: [], modifiers: [],
    effects: EFFECTS.filter((effect) => effect.id === "ambiente"),
    effectOptions: { ambiente: { sceneEnvironmentMode: "impeded-movement", ppCost: 2 } } }];
  return result;
}

it("spends a standard action only for activation and projects the bought strength from the caster", () => {
  const { encounter, session, actor } = scene();
  const next = executeSceneEnvironment(encounter, session, 4, begin, actor);
  expect(next.actionsByParticipant.actor.standard).toBe(0);
  expect(projectEnvironmentAt(next, session, { x: 30, y: 0 })).toEqual([{ kind: "impeded-movement", speedRankReduction: 2 }]);
  expect(projectEnvironmentAt(next, session, { x: 31, y: 0 })).toEqual([]);
  expect(getEnvironmentSpeedReduction(next, session, { x: 10, y: 3 }, { x: 20, y: 3 })).toBe(2);
  expect(() => getEnvironmentSpeedReduction(next, session, { x: -31, y: 0 }, { x: 31, y: 0 })).toThrow(/cruza/);
  expect(getEnvironmentSpeedReduction(next, session, { x: -31, y: 31 }, { x: 31, y: 31 })).toBe(0);
  expect(executeSceneEnvironment(next, session, 4, { ...base, operation: "maintain" }, actor)).toBe(next);
  expect(() => executeSceneEnvironment(next, session, 4, begin, actor)).toThrow(/ativo/);
});

it("does not fabricate a field from stale version, another owner or an unconfigured purchase", () => {
  const { encounter, session, actor } = scene();
  expect(() => executeSceneEnvironment(encounter, session, 5, begin, actor)).toThrow();
  expect(() => executeSceneEnvironment(encounter, session, 4, begin, { ...actor, userId: "foreign" })).toThrow();
  expect(() => executeSceneEnvironment(encounter, session, 4, begin, { ...actor, powers: [] })).toThrow();
  expect(encounter.activeSceneEnvironment).toBeUndefined();
});

it("carries the field into the next own turn, then drops it on loss of source or lack of upkeep", () => {
  const { encounter, session, actor } = scene();
  const next = executeSceneEnvironment(encounter, session, 4, begin, actor);
  const later = { ...next, round: 2 };
  expect(reconcileSceneEnvironmentFields(later, session, { participantId: "actor", round: 1 })).toBe(later);
  expect(reconcileSceneEnvironmentFields(later, session, { participantId: "actor", round: 2 }).activeSceneEnvironment).toBeUndefined();
  expect(reconcileSceneEnvironmentFields({ ...later, completedTurnRoundByParticipant: { actor: 2 } }, session)
    .activeSceneEnvironment).toBeUndefined();
  const disabled = applySessionEvent(session, { type: "apply-condition", condition: {
    id: "stopped", participantId: "actor", conditionId: "incapacitado", label: "Incapacitado", components: ["condition"],
  } }).state;
  expect(reconcileSceneEnvironmentFields(next, disabled).activeSceneEnvironment).toBeUndefined();
  const nextActorTurn = applyEncounterEvent(applyEncounterEvent(
    applyEncounterEvent(next, { type: "advance-turn" }).state, { type: "advance-turn" },
  ).state, { type: "advance-turn" }).state;
  const maintained = executeSceneEnvironment(nextActorTurn, session, 4, { ...base, operation: "maintain" }, actor);
  expect(maintained.activeSceneEnvironment?.[0]?.maintainedRound).toBe(nextActorTurn.round);
  expect(maintained.activeSceneEnvironment?.[0]?.startedVersion).toBe(4);
  expect(maintained.actionsByParticipant.actor.standard).toBe(nextActorTurn.actionsByParticipant.actor.standard);
});
