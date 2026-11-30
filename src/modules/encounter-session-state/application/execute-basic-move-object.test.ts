import { placeCreatedObjectToken } from "./created-object-topology";
import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import { executeBasicMoveObject, type BasicMoveObjectCommand } from "./execute-basic-move-object";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const command: BasicMoveObjectCommand = { type: "basic-move-object", participantId: "actor",
  targetId: "crate-263", powerId: "telekinese", destination: { x: 10, y: 2 }, expectedVersion: 1 };

it("places only a weighed unattended object, consumes a standard action and leaves Damage untouched", () => {
  const { actor, encounter, session } = disarmFixture();
  const character = { ...actor, powers: [{
    id: "telekinese", name: "Telecinese", rank: 3, effects: EFFECTS.filter(({ id }) => id === "mover-objeto"),
    modifiers: [], descriptors: [],
  }] };
  const before = Object.values(encounter.participants).reduce((current, participant) =>
    applyEncounterEvent(current, { type: "add-participant", participant }).state, createEncounterState("object-test"));
  const withObject = (held: boolean) => applyEncounterEvent(
    applyEncounterEvent(before, { type: "add-participant", participant: {
    id: "crate-263", kind: "object", label: "Caixa", initiative: 0, position: { x: 10, y: 0 },
    ...(held ? { heldByParticipantId: "target" } : {}),
  } }).state, { type: "start-encounter" }).state;
  const state = withObject(false);
  const scene = applySessionEvent(session, { type: "register-participant", participantId: "crate-263", kind: "object",
    objectProfile: { material: "wood", baseToughness: 3, thicknessRankAdjustment: 0 },
  }).state;
  const measure = (start: typeof state, massRank: number) => applyEncounterEvent(start,
    { type: "confirm-inanimate-object-mass", participantId: "crate-263", massRank }).state;
  const move = (start: typeof state, input = command, version = 1) =>
    executeBasicMoveObject(start, scene, version, input, character);
  expect(() => move(state)).toThrow(/massa/);
  expect(() => move(measure(state, 4))).toThrow(/Força/);
  expect(() => move(measure(withObject(true), 1))).toThrow(/desassistido/);
  expect(() => move(measure(state, 3), { ...command, targetId: "target" })).toThrow(/inanimado/);
  expect(() => move(measure(state, 3), { ...command, destination: { x: 3, y: 4 } })).toThrow(/destino/);
  const moved = move(measure(state, 3));
  expect(moved.participants["crate-263"].position).toEqual(command.destination);
  expect(moved.participants.actor.position).toEqual(state.participants.actor.position);
  expect(moved.actionsByParticipant.actor).toMatchObject({ standard: 0, move: 1 });
  expect(scene.participants["crate-263"].objectDamageState?.structuralState ?? "intact").toBe("intact");
  expect(() => move(moved, command, 2)).toThrow(/mudou/);
});

it("does not let a player self-adjudicate a destination or inject mass into the command", async () => {
  const { parseEncounterEvent } = await import("@/app/api/encounters/encounter-api");
  const { assertEncounterEventAuthorized } = await import("@/modules/encounter-state/application/encounter-event-policy");
  const { encounter } = disarmFixture();
  const fields = { adminId: "gm", participantUserIds: ["actor"], state: encounter, event: command };
  expect(parseEncounterEvent({ event: command })).toEqual(command);
  expect(() => parseEncounterEvent({ event: { ...command, massRank: -10 } })).toThrow(/comando/);
  expect(() => assertEncounterEventAuthorized({ ...fields, actorId: "actor", isAdministrator: false })).toThrow(/mestre/);
  expect(() => assertEncounterEventAuthorized({ ...fields, actorId: "gm", isAdministrator: true })).not.toThrow();
});

it("can move an active stationary creation as a separate effect, but not after the creation expires", () => {
  const { actor, encounter, session } = disarmFixture();
  const character = { ...actor, powers: [{
    id: "telekinese", name: "Telecinese", rank: 3, effects: EFFECTS.filter(({ id }) => id === "mover-objeto"),
    modifiers: [], descriptors: [],
  }] };
  const objectId = "created-object:telekinesis";
  const placed = placeCreatedObjectToken(encounter, session, {
    kind: "created", actorId: "actor", powerId: "create-power", objectId,
    maintainedRound: encounter.round, volumeRank: 1, effectToughness: 2,
  }, "Barreira", "stone", { x: 9, y: 0 });
  const move = (state = placed.encounter) =>
    executeBasicMoveObject(state, placed.session, 1, { ...command, targetId: objectId }, character);
  expect(move().participants[objectId].position).toEqual(command.destination);
  expect(() => move({ ...placed.encounter, round: encounter.round + 2 })).toThrow(/sustentado/);
});
