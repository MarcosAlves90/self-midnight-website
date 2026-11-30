import { expect, it } from "vitest";
import { addSustainedObjectEffect, maintainSustainedObjectEffect, reconcileSustainedObjectEffects } from "./sustained-object-effects";

const created = { kind: "created", actorId: "hero", powerId: "ice", objectId: "wall",
  maintainedRound: 1, volumeRank: 2, effectToughness: 4 } as const;
const transformed = { kind: "transformed", actorId: "other", powerId: "flux", objectId: "plaque",
  maintainedRound: 1, originalMaterial: "iron", material: "wood" } as const;

it("keeps exact ownership, material and creation Toughness without stacking projections", () => {
  const effects = addSustainedObjectEffect(addSustainedObjectEffect([], created), transformed);
  expect(effects).toEqual([created, transformed]);
  expect(effects[0]).not.toBe(created);
  expect(() => addSustainedObjectEffect(effects, { ...transformed, objectId: created.objectId })).toThrow(/empilhe/);
  expect(() => addSustainedObjectEffect([], { ...created, volumeRank: 5 })).toThrow(/Resistência/);
});

it("allows owner maintenance once per round, and only when the source is still legal", () => {
  const effects = addSustainedObjectEffect([], created);
  const ready = () => true;
  expect(maintainSustainedObjectEffect(effects, "hero", "wall", 1, ready)).toBe(effects);
  expect(() => maintainSustainedObjectEffect(effects, "other", "wall", 2, ready)).toThrow(/autor/);
  expect(() => maintainSustainedObjectEffect(effects, "hero", "wall", 2, () => false)).toThrow(/fonte/);
  expect(() => maintainSustainedObjectEffect(effects, "hero", "wall", 3, ready)).toThrow(/expirou/);
  const updated = maintainSustainedObjectEffect(effects, "hero", "wall", 2, ready);
  expect(updated[0].maintainedRound).toBe(2);
  expect(maintainSustainedObjectEffect(updated, "hero", "wall", 2, ready)).toBe(updated);
});

it("expires only missed upkeep or lost sources, keeping end-of-turn and round transitions distinct", () => {
  const effects = [created, transformed];
  expect(reconcileSustainedObjectEffects(effects, { round: 2, sourceReady: () => true }).active).toBe(effects);
  const missed = reconcileSustainedObjectEffects(effects, {
    round: 2, completedOwnTurn: { participantId: "hero", round: 2 }, sourceReady: () => true,
  });
  expect(missed).toEqual({ active: [transformed], expired: [created] });
  const lost = reconcileSustainedObjectEffects(effects, { round: 1, sourceReady: ({ powerId }) => powerId !== "flux" });
  expect(lost).toEqual({ active: [created], expired: [transformed] });
});
