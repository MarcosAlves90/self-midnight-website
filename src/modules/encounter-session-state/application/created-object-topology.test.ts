import { adjudicateDeviceLifecycle } from "@/modules/asset-uses/domain/device-lifecycle";
import { expect, it } from "vitest";
import { applyEncounterEvent, createEncounterState, listEncounterMapParticipantIds } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import { advanceEncounterTurn } from "../domain/advance-encounter-turn";
import { placeCreatedObjectToken, reconcileEncounterObjectEffects } from "./created-object-topology";
import { getEncounterObjectToughness } from "./project-object-toughness";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const id = "created-object:fixture";
const effect = {
  kind: "created", actorId: "actor", powerId: "create-power", objectId: id,
  maintainedRound: 1, volumeRank: 0, effectToughness: 4,
} as const;
const position = { x: 20, y: 10 };

it("places and damages a stationary map object without ever giving it a turn or a budget", () => {
  const { encounter, session } = disarmFixture();
  const onlyActor = applyEncounterEvent(applyEncounterEvent(createEncounterState("one"),
    { type: "add-participant", participant: encounter.participants.actor }).state, { type: "start-encounter" }).state;
  const placed = placeCreatedObjectToken(onlyActor, session, effect, " Barreira ", "stone", position);
  expect(placed.encounter.initiativeOrder).toEqual(["actor"]);
  expect(Object.keys(placed.encounter.actionsByParticipant)).toEqual(["actor"]);
  expect(listEncounterMapParticipantIds(placed.encounter)).toEqual(["actor", id]);
  expect(placed.encounter.participants[id]).toMatchObject({ label: "Barreira", position, objectMassRank: 0 });
  expect(getEncounterObjectToughness(placed.encounter, placed.session, id, placed.session.participants[id].objectProfile!)).toBe(4);
  expect(() => applyEncounterEvent(placed.encounter, { type: "set-position", participantId: id, position: null })).toThrow(/permanece/);
  expect(() => applyEncounterEvent(placed.encounter, { type: "confirm-inanimate-object-mass", participantId: id, massRank: 3 })).toThrow(/volume/);
  expect(() => applyEncounterEvent(placed.encounter, { type: "delay-turn", participantId: "actor" })).toThrow(/another participant/);
  const round2 = advanceEncounterTurn(placed.encounter, placed.session);
  expect(round2.encounter.round).toBe(2);
  expect(round2.activeParticipantId).toBe("actor");
  expect(listEncounterMapParticipantIds(round2.encounter)).toContain(id);
  const round3 = advanceEncounterTurn(round2.encounter, round2.session);
  expect(round3.encounter.round).toBe(3);
  expect(round3.activeParticipantId).toBe("actor");
  expect(listEncounterMapParticipantIds(round3.encounter)).not.toContain(id);
  expect(round3.session.participants[id]).toBeUndefined();
});

it("discards a lost source atomically, preserving permanent and transformed objects", () => {
  const { encounter, session } = disarmFixture();
  const placed = placeCreatedObjectToken(encounter, session, effect, "Objeto", "wood", position);
  const withPermanent = {
    ...placed.encounter,
    sustainedObjectEffects: [...placed.encounter.sustainedObjectEffects!, {
      kind: "transformed" as const, actorId: "actor", powerId: "transform",
      objectId: "object", originalMaterial: "iron" as const, material: "paper" as const, maintainedRound: 1,
    }],
    perceptionBlockers: [{ participantId: id, sense: "visual" as const }],
  };
  const stopped = applySessionEvent(placed.session, { type: "apply-condition", condition: {
    id: "no-sustain", participantId: "actor", label: "Incapacitado", conditionId: "incapacitated", components: ["incapacitated"],
  } }).state;
  const pruned = reconcileEncounterObjectEffects(withPermanent, stopped);
  expect(pruned.encounter.participants[id]).toBeUndefined();
  expect(pruned.session.participants[id]).toBeUndefined();
  expect(pruned.encounter.participants.object).toEqual(encounter.participants.object);
  expect(pruned.encounter.sustainedObjectEffects).toBeUndefined();
  expect(pruned.encounter.perceptionBlockers).toEqual([]);
  expect(pruned.encounter.initiativeOrder).toEqual(encounter.initiativeOrder);
  expect(pruned.encounter.actionsByParticipant).toBe(encounter.actionsByParticipant);
  expect(() => placeCreatedObjectToken(encounter, session, { ...effect, objectId: "actor" }, "Objeto", "wood", position)).toThrow(/novo objeto/);
  expect(() => placeCreatedObjectToken(encounter, { ...stopped, participants: { ...session.participants, actor: stopped.participants.actor } }, effect, "Objeto", "wood", position)).toThrow(/fonte/);
});

it("removes a creation when its linked Device is lost and does not revive it on recovery", () => {
  const { encounter, session } = disarmFixture();
  const placed = placeCreatedObjectToken(encounter, session, effect, "Barreira", "stone", position);
  const emitter = { id: "device", name: "Emissor", kind: "device" as const,
    pointCost: 5, linkedPowerIds: [effect.powerId] };
  const powers = new Set([effect.powerId]);
  const lost = adjudicateDeviceLifecycle(placed.session, [emitter], powers, {
    participantId: "actor", assetId: emitter.id, operation: "off-action-loss",
  });
  const removed = reconcileEncounterObjectEffects(placed.encounter, lost);
  expect(removed.encounter.participants[id]).toBeUndefined();
  expect(removed.session.participants[id]).toBeUndefined();
  const restored = adjudicateDeviceLifecycle(removed.session, [emitter], powers, {
    participantId: "actor", assetId: emitter.id, operation: "recover",
  });
  expect(reconcileEncounterObjectEffects(removed.encounter, restored).encounter.sustainedObjectEffects).toBeUndefined();
});
