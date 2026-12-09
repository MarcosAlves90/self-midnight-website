import { expect, it } from "vitest";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { getEncounterImmortalitySources } from "./encounter-immortality-source";
import type { Power } from "@/modules/powers";
import { EFFECTS } from "@/lib/powers/effects";

const purchased: Power = {
  id: "recovery", name: "Return", rank: 13, descriptors: [],
  effects: EFFECTS.filter(({ id }) => id === "imortalidade"), modifiers: [],
};

it("requires the exact linked owner, exact sheet, and an eligible permanent effect", () => {
  const { encounter, session, actor, holder } = disarmFixture();
  const read = (powers: Power[]) =>
    getEncounterImmortalitySources(encounter, session, "holder", { ...holder, powers });
  expect(read([purchased])).toEqual([{ powerId: "recovery", effectiveRank: 13, available: true, limited: false }]);
  expect(read([purchased, { ...purchased }])).toEqual([]);
  expect(read([{ ...purchased, rank: 0 }])).toEqual([]);
  expect(read([{ ...purchased, effects: [{ ...purchased.effects[0], duration: "sustentado" }] }])).toEqual([]);
  expect(getEncounterImmortalitySources(encounter, session, "holder", { ...actor, powers: [purchased] })).toEqual([]);
  expect(getEncounterImmortalitySources(encounter, session, "holder", { ...holder, userId: actor.userId, powers: [purchased] })).toEqual([]);
});

it("recognizes an applicable limitation without accepting an unrelated modifier scope", () => {
  const { encounter, session, holder } = disarmFixture();
  const modifier = { id: "limitado", name: "Limited", type: "falha" as const, costPerRank: -1, description: "" };
  const decorate = (id: string, appliesTo: string[]) => ({
    ...purchased, id, modifiers: [{ id: "limit", modifierId: modifier.id, modifier, appliesTo }],
  });
  expect(getEncounterImmortalitySources(encounter, session, "holder", { ...holder, powers: [
    decorate("conditional", ["imortalidade"]), decorate("unrelated", ["dano"]),
  ] })).toMatchObject([
    { powerId: "unrelated", limited: false },
    { powerId: "conditional", limited: true },
  ]);
});
