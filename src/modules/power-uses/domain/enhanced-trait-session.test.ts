import { expect, it } from "vitest";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { projectCharacterDefenses } from "../../character-defense";
import { applySessionEvent } from "../../session-state";
import { getCharacterSkillCheckModifiers } from "../../skill-resolution";
import { collectSessionAttackAbilityModifiers } from "../../session-state/domain/session-attack-modifiers";
import { setEnhancedTraitSources, getEnhancedTraitRank, reconcileSessionEnhancedTraits, type ActiveEnhancedTraitSource } from "./enhanced-trait-session";

const abilities: ActiveEnhancedTraitSource = {
  powerId: "abilities", kind: "ability", pointsPerRank: 2, maintainedRound: 1,
  additions: [{ traitId: "LUT", rank: 2 }, { traitId: "VIG", rank: 1 }],
};
const skill: ActiveEnhancedTraitSource = {
  powerId: "expert", kind: "skill", pointsPerRank: 0.5, maintainedRound: 1, additions: [{ traitId: "TECNOLOGIA", rank: 3 }],
};

it("projects only live additions in defenses, attack and a trained skill, without editing the sheet", () => {
  const { session, actor } = disarmFixture();
  const initial = projectCharacterDefenses(actor);
  const next = setEnhancedTraitSources(session, "actor", [abilities, skill]);
  const projected = projectCharacterDefenses({ ...actor, session: next, participantId: "actor" });
  expect(projected.aparar.total).toBe(initial.aparar.total + 2);
  expect(projected.fortitude.total).toBe(initial.fortitude.total + 1);
  expect(collectSessionAttackAbilityModifiers(next, { attackerId: "actor", range: "close" })).toEqual([
    { label: "Característica Aumentada", value: 2 },
  ]);
  const technology = INITIAL_SKILLS.find((entry) => entry.id === "TECNOLOGIA")!;
  const checks = getCharacterSkillCheckModifiers({ skill: technology, attributes: actor.attributes, session: next, participantId: "actor" });
  expect(checks).toContainEqual({ label: "Característica Aumentada", value: 3 });
  expect(session.participants.actor.activeEnhancedTraits).toBeUndefined();
  expect(actor.attributes.find(({ id }) => id === "LUT")?.value).toBe(initial.aparar.base);
});

it("fails closed on overlap and expires after the owner's missed turn or incapacitation", () => {
  const { session } = disarmFixture();
  expect(() => setEnhancedTraitSources(session, "actor", [abilities, { ...abilities, powerId: "overlap" }])).toThrow(/sobreposto/);
  expect(() => setEnhancedTraitSources(session, "actor", [{ ...skill, pointsPerRank: 2 }])).toThrow(/inválido/);
  const active = setEnhancedTraitSources(session, "actor", [abilities]);
  expect(reconcileSessionEnhancedTraits(active, { currentRound: 2 })).toBe(active);
  const expired = reconcileSessionEnhancedTraits(active, { currentRound: 2, completedOwnTurn: { participantId: "actor", round: 2 } });
  expect(getEnhancedTraitRank(expired, "actor", "ability", "LUT")).toBe(0);
  const stopped = applySessionEvent(active, { type: "apply-condition", condition: {
    id: "incapacitated", participantId: "actor", conditionId: "incapacitated", label: "Incapacitado", components: ["incapacitated"],
  } }).state;
  expect(getEnhancedTraitRank(stopped, "actor", "ability", "LUT")).toBe(0);
  expect(reconcileSessionEnhancedTraits(stopped, { currentRound: 1 }).participants.actor.activeEnhancedTraits).toBeUndefined();
});
