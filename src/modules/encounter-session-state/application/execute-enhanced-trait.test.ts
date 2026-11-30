import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { getEnhancedTraitRank } from "@/modules/power-uses/domain/enhanced-trait-session";
import { setPersonalSizeSnapshot } from "@/modules/power-uses/domain/personal-size-session";
import { executeEnhancedTrait, type EnhancedTraitCommand } from "./execute-enhanced-trait";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const effectId = "caracteristica-aumentada";
const source = (id: string, traitId: string, rank: number, ppCost = 2) => ({
  id, name: "Aumentar", rank, effects: EFFECTS.filter((row) => row.id === effectId),
  modifiers: [], descriptors: [],
  effectOptions: { [effectId]: { ppCost, selections: { [traitId]: rank } } },
});
const activate: EnhancedTraitCommand = {
  type: "manage-enhanced-trait", participantId: "actor", powerId: "strength", operation: "activate", expectedVersion: 4,
};

it("activates the exact typed source, permits disjoint traits and never stacks a second source for the same trait", () => {
  const { encounter, actor, session } = disarmFixture();
  const character = { ...actor, powers: [source("strength", "FOR", 2), source("same", "FOR", 1), source("luck", "PRE", 1)] };
  const first = executeEnhancedTrait(encounter, session, 4, activate, character);
  expect(getEnhancedTraitRank(first.session, "actor", "ability", "FOR")).toBe(2);
  expect(first.encounter.actionsByParticipant.actor).toEqual(encounter.actionsByParticipant.actor);
  const second = executeEnhancedTrait(first.encounter, first.session, 4, { ...activate, powerId: "luck" }, character);
  expect(getEnhancedTraitRank(second.session, "actor", "ability", "PRE")).toBe(1);
  expect(() => executeEnhancedTrait(second.encounter, second.session, 4, { ...activate, powerId: "same" }, character)).toThrow(/sobreposto/);
  const dropped = executeEnhancedTrait(second.encounter, second.session, 4, { ...activate, operation: "end" }, character);
  expect(getEnhancedTraitRank(dropped.session, "actor", "ability", "FOR")).toBe(0);
  expect(getEnhancedTraitRank(dropped.session, "actor", "ability", "PRE")).toBe(1);
  expect(session.participants.actor.activeEnhancedTraits).toBeUndefined();
  expect(() => executeEnhancedTrait(first.encounter, first.session, 4, { ...activate, operation: "maintain" },
    { ...character, powers: [source("strength", "FOR", 3)] })).toThrow(/mudou/);
});

it("rejects ineffective assumptions about size stacking, direct skill caps, and a different owner's sheet", () => {
  const { encounter, actor, session } = disarmFixture();
  const character = { ...actor, powers: [source("strength", "FOR", 2), source("skill", "ATLETISMO", 20, 0.5)] };
  const size = setPersonalSizeSnapshot(session, "actor", {
    powerId: "size", effect: "crescimento", rank: 3, normalSizeRank: -2, maintainedRound: encounter.round,
  });
  expect(() => executeEnhancedTrait(encounter, size, 4, activate, character)).toThrow(/tamanho/);
  expect(() => executeEnhancedTrait(encounter, session, 4, { ...activate, powerId: "skill" }, character)).toThrow(/perícia/);
  expect(() => executeEnhancedTrait(encounter, session, 4, activate, { ...character, userId: "foreign" })).toThrow(/ficha/);
});
