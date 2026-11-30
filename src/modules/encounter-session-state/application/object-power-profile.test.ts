import type { CharacterDocument } from "@/lib/types/character";
import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { listBasicObjectPowerOptions } from "./object-power-profile";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

it("only lists independently valid basic object powers for the active correctly linked sheet", () => {
  const { actor, encounter, session } = disarmFixture();
  const create = { id: "shape", name: "Forma", rank: 2, modifiers: [], descriptors: [],
    effects: EFFECTS.filter((entry) => entry.id === "criar") };
  const transform = { ...create, id: "transmute", name: "Transmutar",
    effects: EFFECTS.filter((entry) => entry.id === "transformacao") };
  const sheet: CharacterDocument = { ...actor, powers: [
    create,
    { ...transform, effectOptions: { transformacao: { ppCost: 5, rank: 6 } } },
    { ...transform, id: "category", effectOptions: { transformacao: { ppCost: 3 } } },
    { ...create, id: "damaged-entry", rank: -1 },
    { ...create, id: "complex", effectOptions: { criar: { range: "pessoal" as const } } },
  ] };
  expect(listBasicObjectPowerOptions(encounter, session, sheet)).toEqual([
    { powerId: "shape", label: "Forma", effectId: "criar", rank: 2 },
    { powerId: "transmute", label: "Transmutar", effectId: "transformacao", rank: 6, transformCost: 5 },
  ]);
  expect(listBasicObjectPowerOptions(encounter, session, { ...sheet, userId: "unrelated" })).toEqual([]);
  expect(listBasicObjectPowerOptions({ ...encounter, activeParticipantId: "holder" }, session, sheet)).toEqual([]);
});
