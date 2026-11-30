import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { applyEncounterEvent, type EncounterState } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import { executeSustainedObjectAction, type SustainedObjectActionCommand } from "./execute-sustained-object-action";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { getEncounterObjectToughness } from "./project-object-toughness";

const base = { participantId: "actor", expectedVersion: 4 } as const;
const create = { ...base, type: "basic-create-object", powerId: "create", material: "wood",
  label: "Barreira", destination: { x: 12, y: 6 }, volumeRank: 2 } as const;
const transform = { ...base, type: "basic-transform-object", powerId: "transform", material: "paper",
  targetId: "object", confirmedPair: { from: "iron", to: "paper" } } as const;

function setup() {
  const { actor, encounter, session } = disarmFixture();
  const character = { ...actor, powers: [
    { id: "create", name: "Criar", rank: 3, effects: EFFECTS.filter(({ id }) => id === "criar"), modifiers: [], descriptors: [] },
    { id: "transform", name: "Transformação", rank: 6, effects: EFFECTS.filter(({ id }) => id === "transformacao"), modifiers: [], descriptors: [] },
  ] };
  const scene = applySessionEvent(session, { type: "register-participant", participantId: "object", kind: "object",
    objectProfile: { material: "iron", baseToughness: 7, thicknessRankAdjustment: 1 },
  }).state;
  return { character, scene, encounter };
}

it("creates a token using the source's real rank, and rejects replay, oversized and blocked placement", () => {
  const { character, scene, encounter } = setup();
  const run = (event: SustainedObjectActionCommand, version = 4, state = encounter) =>
    executeSustainedObjectAction(state, scene, version, event, character);
  const result = run(create);
  const object = result.encounter.participants["created-object:4"];
  expect(object).toMatchObject({ objectMassRank: 2, position: create.destination });
  expect(getEncounterObjectToughness(result.encounter, result.session, object.id, result.session.participants[object.id].objectProfile!)).toBe(3);
  expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  expect(() => run(create, 5)).toThrow(/mudou/);
  expect(() => run({ ...create, volumeRank: 4 })).toThrow(/volume/);
  expect(() => run({ ...create, destination: { x: 301, y: 0 } })).toThrow(/alcance/);
  expect(() => run({ ...create, destination: { x: 3, y: 4 } })).toThrow(/posição livre/);
  const blocked = applyEncounterEvent(encounter, { type: "add-line-of-effect-blocker", blocker: {
    id: "parede", start: { x: 5, y: -5 }, end: { x: 5, y: 10 },
  } }).state;
  expect(() => run(create, 4, blocked)).toThrow(/bloqueio/);
  expect(encounter.actionsByParticipant.actor.standard).toBe(1);
});

it("only transforms a known unattended mass and an explicitly confirmed allowed pair without mutating baseline", () => {
  const { character, scene, encounter } = setup();
  const { heldByParticipantId: _held, ...unheld } = encounter.participants.object;
  const state: EncounterState = { ...encounter, participants: { ...encounter.participants, object: {
    ...unheld, objectMassRank: 0, position: { x: 0, y: 5 },
  } } };
  const resolve = (command: SustainedObjectActionCommand, current = state) =>
    executeSustainedObjectAction(current, scene, 4, command, character);
  const changed = resolve(transform);
  expect(changed.session).toBe(scene);
  const original = scene.participants.object.objectProfile!;
  expect(original.material).toBe("iron");
  expect(getEncounterObjectToughness(changed.encounter, changed.session, "object", original)).toBe(1);
  expect(() => resolve({ ...transform, confirmedPair: undefined })).toThrow(/par/);
  expect(() => resolve({ ...transform, confirmedPair: { from: "stone", to: "paper" } })).toThrow(/par/);
  expect(() => resolve(transform, { ...state, participants: {
    ...state.participants, object: { ...state.participants.object, objectMassRank: 1 },
  } })).toThrow(/massa/);
  expect(() => resolve(transform, { ...state, participants: {
    ...state.participants, object: { ...state.participants.object, heldByParticipantId: "holder" },
  } })).toThrow(/desassistido/);
  expect(() => resolve(transform, changed.encounter)).toThrow(/não empilhe/);
});

it("maintains idempotently and recreates only the right damaged token by spending a standard action", () => {
  const { character, scene, encounter } = setup();
  const created = executeSustainedObjectAction(encounter, scene, 4, create, character);
  const targetId = "created-object:4";
  const maintain = { ...base, type: "maintain-object-effect", powerId: "create", targetId } as const;
  const maintained = executeSustainedObjectAction(created.encounter, created.session, 4, maintain, character);
  expect(maintained.encounter).toBe(created.encounter);
  const damaged = applySessionEvent(created.session, { type: "adjudicate-object-damage", participantId: targetId,
    intent: "damage", failureDegrees: 3, source: "toughness-check",
  }).state;
  const round2 = { ...created.encounter, round: 2, actionsByParticipant: encounter.actionsByParticipant };
  const recreated = executeSustainedObjectAction(round2, damaged, 4, { ...maintain, type: "recreate-object" }, character);
  expect(recreated.encounter.sustainedObjectEffects?.[0].maintainedRound).toBe(2);
  expect(recreated.session.participants[targetId].objectDamageState?.structuralState).toBe("intact");
  expect(recreated.encounter.actionsByParticipant.actor.standard).toBe(0);
  expect(() => executeSustainedObjectAction(round2, damaged, 4, { ...maintain, targetId: "object" }, character)).toThrow(/fonte exata/);
});

it("rejects forged capacity, pair fields and cross-owner maintenance at the entry points", async () => {
  const { parseEncounterEvent } = await import("@/app/api/encounters/encounter-api");
  const { assertEncounterEventAuthorized } = await import("@/modules/encounter-state/application/encounter-event-policy");
  const { encounter } = setup();
  expect(parseEncounterEvent({ event: create })).toEqual(create);
  expect(parseEncounterEvent({ event: transform })).toEqual(transform);
  expect(() => parseEncounterEvent({ event: { ...transform, ppCost: 5 } })).toThrow(/comando/i);
  expect(() => parseEncounterEvent({ event: { ...transform, confirmedPair: { from: "iron", to: "wood" } } })).toThrow(/par/i);
  const gm = { adminId: "gm", participantUserIds: ["actor", "holder"], state: encounter };
  expect(() => assertEncounterEventAuthorized({ ...gm, event: transform, actorId: "actor", isAdministrator: true })).toThrow(/mestre/);
  expect(() => assertEncounterEventAuthorized({ ...gm, event: transform, actorId: "gm", isAdministrator: true })).not.toThrow();
  const maintain = { ...base, type: "maintain-object-effect", targetId: "object", powerId: "transform" } as const;
  expect(() => assertEncounterEventAuthorized({ ...gm, event: maintain, actorId: "holder", isAdministrator: false })).toThrow(/autor/);
  expect(() => assertEncounterEventAuthorized({ ...gm, event: maintain, actorId: "actor", isAdministrator: false })).not.toThrow();
});
