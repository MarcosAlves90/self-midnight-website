import { expect, it } from "vitest";
import { applyEncounterEvent, assertEncounterAnchorsUnchanged, createEncounterState } from "./encounter-state";
import { assertEncounterEventAuthorized } from "../application/encounter-event-policy";

const at = { x: 0, y: 0 };
const destination = { x: 5, y: 0 };
const lock = { type: "set-position-lock", participantId: "token", anchor: "token", locked: true, expectedVersion: 1 } as const;
const seed = () => applyEncounterEvent(createEncounterState("table"), {
  type: "add-participant", participant: { id: "token", label: "Ficha", initiative: 0, position: at },
}).state;

it("limits lock changes to the Mesa GM, and keeps locked coordinates until an explicit unlock", () => {
  const state = seed();
  const auth = { actorId: "guest", adminId: "owner", tabletop: true, participantUserIds: ["guest"], state, event: lock };
  expect(() => assertEncounterEventAuthorized({ ...auth, isAdministrator: false })).toThrow("Só o mestre");
  expect(() => assertEncounterEventAuthorized({ ...auth, isAdministrator: true })).not.toThrow();
  expect(() => assertEncounterEventAuthorized({ ...auth, tabletop: false, isAdministrator: true })).toThrow("Só o mestre");
  const locked = applyEncounterEvent(state, lock).state;
  expect(locked.participants.token.positionLocked).toBe(true);
  expect(applyEncounterEvent(locked, lock)).toEqual({ state: locked, changed: false });
  expect(() => applyEncounterEvent(locked, { type: "set-position", participantId: "token", position: destination })).toThrow("travada");
  expect(() => applyEncounterEvent(locked, { type: "set-position", participantId: "token", position: null })).toThrow("travada");
  expect(applyEncounterEvent(locked, { type: "set-position", participantId: "token", position: at }).state.participants.token.positionLocked).toBe(true);
  const unlocked = applyEncounterEvent(locked, { ...lock, locked: false }).state;
  expect(unlocked.participants.token.positionLocked).toBeUndefined();
  expect(applyEncounterEvent(unlocked, { type: "set-position", participantId: "token", position: destination }).state.participants.token.position).toEqual(destination);
});

it("checks both anchors independently even for an indirect movement result", () => {
  const state = seed();
  const original = state.participants.token;
  const before = { ...state, participants: { token: { ...original, vehiclePosition: at, vehiclePositionLocked: true as const } } };
  const after = { ...before, participants: { token: { ...before.participants.token, position: destination } } };
  expect(() => assertEncounterAnchorsUnchanged(before, after)).not.toThrow();
  expect(() => assertEncounterAnchorsUnchanged(before, {
    ...after, participants: { token: { ...after.participants.token, vehiclePosition: destination } },
  })).toThrow("travada");
  expect(() => assertEncounterAnchorsUnchanged(before, { ...after, participants: {} })).not.toThrow();
});
