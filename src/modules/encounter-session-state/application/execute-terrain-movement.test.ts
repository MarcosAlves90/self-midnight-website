import { describe, expect, it } from "vitest";
import { applyEncounterEvent, type EncounterPosition } from "@/modules/encounter-state";
import { EFFECTS } from "@/lib/powers/effects";
import { createMaintainedMovementOptions } from "@/modules/power-uses/domain/maintained-movement";
import { applySessionEvent } from "@/modules/session-state";
import { executeTerrainMovement } from "./execute-terrain-movement";
import { listChargeMovementModes } from "./prepare-ground-charge";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const command = {
  type: "terrain-movement", participantId: "actor", powerId: "water-power",
  destination: { x: 30, y: 0 }, expectedVersion: 3,
} as const;
function fixture(medium: "water" | "rock" = "water", waterWalk = false) {
  const { encounter, session, actor } = disarmFixture();
  const effectId = waterWalk ? "movimento" : medium === "water" ? "natacao" : "escavacao";
  const power = {
    id: "water-power", name: "Poder", rank: waterWalk ? 1 : medium === "water" ? 2 : 7,
    ...(waterWalk ? { effectOptions: { movimento: { selections: { "andar-agua": 1 } } } } : {}),
    descriptors: [], modifiers: [], effects: EFFECTS.filter(({ id }) => id === effectId),
  };
  const character = { ...actor, powers: [power] };
  const state = applyEncounterEvent(encounter, {
    type: "add-confirmed-movement-zone", zone: {
      id: "confirmed", medium, min: { x: 0, y: -1 }, max: { x: 40, y: 5 },
    },
  }).state;
  const effect = createMaintainedMovementOptions(character.powers)[0];
  const seeded = { ...session, participants: {
    ...session.participants, actor: {
      ...session.participants.actor, movementEffects: [{ ...effect, status: "active" as const, maintainedRound: state.round }],
    },
  } };
  return { state, seeded, character };
}

describe("typed terrain movement", () => {
  it.each(["water", "rock"] as const)("uses a current active power and spends exactly one move in %s", (medium) => {
    const { state, seeded, character } = fixture(medium);
    const moved = executeTerrainMovement(state, seeded, 3, command, character);
    expect(moved.participants.actor.position).toEqual(command.destination);
    expect(moved.actionsByParticipant.actor).toMatchObject({ move: 0, standard: 1 });
    expect(state.participants.actor.position).toEqual({ x: 0, y: 0 });
    expect(listChargeMovementModes(character, { session: seeded, participantId: "actor" }))
      .toEqual([{ mode: "ground", rank: 0, label: "A pé" }]);
    expect(() => executeTerrainMovement(moved, seeded, 4, command, character)).toThrow(/mudou/);
  });

  it("rejects forged capability, uncovered medium, solid route, occupation and limited distance", () => {
    const { state, seeded, character } = fixture();
    const run = (next = state, destination: EncounterPosition = command.destination, nextSession = seeded, sheet = character) =>
      executeTerrainMovement(next, nextSession, 3, { ...command, destination }, sheet);
    expect(() => run(state, { x: 41, y: 0 })).toThrow(/região/);
    expect(() => run(state, { x: 31, y: 0 })).toThrow(/30 pés/);
    expect(() => run(state, { x: 3, y: 4 })).toThrow(/ocupado/);
    expect(() => run(state, command.destination, seeded, { ...character, powers: [] })).toThrow(/fonte/);
    expect(() => run(applyEncounterEvent(state, { type: "add-line-of-effect-blocker",
      blocker: { id: "barreira", start: { x: 10, y: -1 }, end: { x: 10, y: 2 } },
    }).state)).toThrow(/obstáculo/);
    const hindered = applySessionEvent(seeded, { type: "apply-condition", condition: {
      id: "slowed", participantId: "actor", conditionId: "hindered", label: "Lento", components: ["hindered"],
    } }).state;
    expect(() => executeTerrainMovement(state, hindered, 3, command, character)).toThrow(/15 pés/);
    expect(state.actionsByParticipant.actor).toMatchObject({ move: 1, standard: 1 });
  });
});

it("uses bought Water-Walking only on confirmed water and preserves ground speed and posture limits", () => {
  const { state, seeded, character } = fixture("water", true);
  expect(executeTerrainMovement(state, seeded, 3, command, character).participants.actor.position).toEqual(command.destination);
  expect(() => executeTerrainMovement(state, seeded, 3, { ...command, destination: { x: 31, y: 0 } }, character)).toThrow(/30 pés/);
  expect(() => executeTerrainMovement({ ...state, confirmedMovementZones: [] }, seeded, 3, command, character)).toThrow(/região/);
  expect(() => executeTerrainMovement({ ...state, round: 3 }, seeded, 3, command, character)).toThrow(/fonte/);
  const prone = applySessionEvent(seeded, { type: "apply-condition", condition: {
    id: "on-water", participantId: "actor", conditionId: "prone", label: "Caído", components: ["prone"],
  } }).state;
  expect(() => executeTerrainMovement(state, prone, 3, command, character)).toThrow(/estado atual/);
  const seaRock = fixture("rock", true);
  expect(() => executeTerrainMovement(seaRock.state, seaRock.seeded, 3, command, seaRock.character)).toThrow(/região/);
  for (const selections of [{}, { "andar-agua": 2 }, { "andar-agua": 1, deslizar: 1 }, { another: 1 }]) {
    expect(createMaintainedMovementOptions([{ ...character.powers[0], effectOptions: { movimento: { selections } } }])).toEqual([]);
  }
});

it.each([
  ["velocidade", "open-ground", "open-air"],
  ["voo", "open-air", "open-ground"],
] as const)("uses purchased %s only on its confirmed movement plane", (effectId, medium, wrongMedium) => {
  const fixtures = fixture();
  const power = { id: command.powerId, name: "Rota", rank: 1, descriptors: [], modifiers: [],
    effects: EFFECTS.filter(({ id }) => id === effectId) };
  const sheet = { ...fixtures.character, powers: [power] };
  const seed = createMaintainedMovementOptions(sheet.powers)[0];
  const session = { ...fixtures.seeded, participants: { ...fixtures.seeded.participants, actor: {
    ...fixtures.seeded.participants.actor, movementEffects: [{ ...seed, status: "active" as const, maintainedRound: fixtures.state.round }],
  } } };
  const state = applyEncounterEvent({ ...fixtures.state, confirmedMovementZones: [] }, {
    type: "add-confirmed-movement-zone", zone: { id: "plane", medium, min: { x: 0, y: -5 }, max: { x: 70, y: 5 } },
  }).state;
  const boundary = { ...command, destination: { x: 60, y: 0 } };
  expect(executeTerrainMovement(state, session, 3, boundary, sheet).participants.actor.position).toEqual(boundary.destination);
  expect(() => executeTerrainMovement(state, session, 3, { ...boundary, destination: { x: 61, y: 0 } }, sheet)).toThrow(/60 pés/);
  const wrong = { ...state, confirmedMovementZones: state.confirmedMovementZones?.map((zone) => ({ ...zone, medium: wrongMedium })) };
  expect(() => executeTerrainMovement(wrong, session, 3, boundary, sheet)).toThrow(/região/);
});
