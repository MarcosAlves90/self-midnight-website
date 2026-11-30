import { expect, it } from "vitest";
import { getEncounterObjectToughness } from "./project-object-toughness";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { applySessionEvent } from "@/modules/session-state";
import type { SustainedObjectEffect } from "@/modules/power-uses/domain/sustained-object-effects";

it("uses the live effect's Toughness without replacing an ordinary object's persisted profile", () => {
  const { encounter, session: originalSession } = disarmFixture();
  const profile = { material: "iron", baseToughness: 7, thicknessRankAdjustment: 1 } as const;
  const session = applySessionEvent(originalSession, { type: "register-participant", participantId: "object", kind: "object", objectProfile: profile }).state;
  const common = { actorId: "actor", powerId: "power", objectId: "object", maintainedRound: encounter.round };
  const created = { ...common, kind: "created", volumeRank: 0, effectToughness: 5 } as const;
  const transformed = { ...common, kind: "transformed", originalMaterial: "iron", material: "wood" } as const;
  const effective = (row: SustainedObjectEffect, active = session, round = encounter.round) =>
    getEncounterObjectToughness({ ...encounter, round, sustainedObjectEffects: [row] }, active, "object", profile);
  expect(effective(created)).toBe(5);
  expect(effective(transformed)).toBe(4);
  expect(effective({ ...transformed, originalMaterial: "glass" })).toBe(8);
  expect(effective(transformed, session, encounter.round + 2)).toBe(8);
  const incapacitated = applySessionEvent(session, { type: "apply-condition", condition: {
    id: "no-sustain", participantId: "actor", label: "Incapacitado", conditionId: "incapacitated", components: ["incapacitated"],
  } }).state;
  expect(() => effective(created, incapacitated)).toThrow(/não está mais sustentado/);
  expect(effective(transformed, incapacitated)).toBe(8);
  expect(profile).toEqual({ material: "iron", baseToughness: 7, thicknessRankAdjustment: 1 });
});
