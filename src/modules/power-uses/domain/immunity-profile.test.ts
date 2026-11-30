import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { adjudicateDeviceLifecycle } from "@/modules/asset-uses/domain/device-lifecycle";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { BASIC_IMMUNITIES, hasVerifiedImmunity, readBasicImmunity, type BasicImmunity } from "./immunity-profile";

const power = (id: BasicImmunity) => ({
  id: "immune", name: "Imunidade", rank: BASIC_IMMUNITIES[id].rank, effects: EFFECTS.filter((row) => row.id === "imunidade"),
  modifiers: [], descriptors: [], effectOptions: { imunidade: { immunityProfile: id } },
});
it("requires the purchased scope and matches exact declared descriptors", () => {
  const { encounter, session } = disarmFixture();
  const input = { encounter, session, targetId: "holder" };
  const fire = power("fire-damage");
  expect(readBasicImmunity({ ...fire, rank: 1 })).toBeUndefined();
  expect(readBasicImmunity({ ...fire, effectOptions: { imunidade: {} } })).toBeUndefined();
  expect(hasVerifiedImmunity({ ...input, targetPowers: [fire], cause: "damage", descriptors: ["Fogo"] })).toBe(true);
  expect(hasVerifiedImmunity({ ...input, targetPowers: [fire], cause: "affliction", descriptors: ["Fogo"] })).toBe(false);
  expect(hasVerifiedImmunity({ ...input, targetPowers: [power("fire-effects")], cause: "affliction", descriptors: ["Fogo"] })).toBe(true);
  expect(hasVerifiedImmunity({ ...input, targetPowers: [fire], cause: "damage", descriptors: ["Fogo-fátuo"] })).toBe(false);
  expect(hasVerifiedImmunity({ ...input, targetPowers: [power("critical-hits")], cause: "critical" })).toBe(true);
  expect(hasVerifiedImmunity({ ...input, targetPowers: [power("suffocation")], cause: "suffocation" })).toBe(true);
  expect(hasVerifiedImmunity({ ...input, cause: "suffocation" })).toBe(false);
});
it("does not protect after the only granting Device is lost", () => {
  const { encounter, session } = disarmFixture();
  const source = power("poison");
  const asset = { id: "gear", name: "Filtro", kind: "device" as const, pointCost: 3, linkedPowerIds: [source.id] };
  const lost = adjudicateDeviceLifecycle(session, [asset], new Set([source.id]), {
    participantId: "holder", assetId: asset.id, operation: "off-action-loss",
  });
  expect(hasVerifiedImmunity({ encounter, session: lost, targetId: "holder", targetPowers: [source],
    cause: "damage", descriptors: ["veneno"] })).toBe(false);
});
