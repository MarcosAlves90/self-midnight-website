import { describe, expect, it } from "vitest";
import { addConfirmedMovementZone, mediumAlongConfirmedPath, parseConfirmedMovementZone } from "./confirmed-movement-terrain";

const water = { id: "reservatorio", medium: "water", min: { x: 0, y: 0 }, max: { x: 40, y: 80 } } as const;

describe("confirmed movement terrain geometry", () => {
  it("copies confirmation and proves the boundary without filling uncovered gaps", () => {
    const zone = parseConfirmedMovementZone(water);
    expect(zone.min).not.toBe(water.min);
    expect(mediumAlongConfirmedPath([zone], water.min, water.max)).toBe("water");
    expect(mediumAlongConfirmedPath([zone], { x: -1, y: 0 }, water.max)).toBeUndefined();
    const distinct = addConfirmedMovementZone([zone], { ...water, id: "separado", min: { x: 41, y: 0 }, max: { x: 70, y: 90 } });
    expect(mediumAlongConfirmedPath(distinct, { x: 0, y: 0 }, { x: 70, y: 90 })).toBeUndefined();
  });

  it("rejects duplicate IDs, ambiguous boundaries and unrecognized physical media", () => {
    const zones = [parseConfirmedMovementZone(water)];
    expect(() => addConfirmedMovementZone(zones, { ...water })).toThrow(/conflito/);
    expect(() => addConfirmedMovementZone(zones, { ...water, id: "piso", min: { x: 40, y: 0 }, max: { x: 50, y: 4 } })).toThrow(/conflito/);
    for (const input of [
      { ...water, medium: "cor azul" }, { ...water, min: { x: 40, y: 0 } },
      { ...water, max: { x: 4.5, y: 4 } }, { ...water, gmSaysSo: true },
    ]) expect(() => parseConfirmedMovementZone(input)).toThrow(/Terreno/);
    expect(zones).toHaveLength(1);
  });
});

it("routes exact map changes through owner-only authorization and encounter state", async () => {
  const { parseEncounterEvent } = await import("@/app/api/encounters/encounter-api");
  const { assertEncounterEventAuthorized } = await import("../application/encounter-event-policy");
  const { applyEncounterEvent, createEncounterState } = await import("./encounter-state");
  const state = createEncounterState("terrain");
  const event = parseEncounterEvent({ event: { type: "add-confirmed-movement-zone", zone: water } });
  const auth = { actorId: "gm", adminId: "gm", isAdministrator: true, participantUserIds: ["player"], state, event };
  expect(() => assertEncounterEventAuthorized({ ...auth, actorId: "player", isAdministrator: false })).toThrow(/mestre/);
  expect(() => assertEncounterEventAuthorized({ ...auth, actorId: "player" })).toThrow(/mestre/);
  expect(() => assertEncounterEventAuthorized(auth)).not.toThrow();
  const stored = applyEncounterEvent(state, event as Extract<typeof event, { type: "add-confirmed-movement-zone" }>).state;
  expect(state.confirmedMovementZones).toBeUndefined();
  expect(stored.confirmedMovementZones).toEqual([water]);
  expect(() => parseEncounterEvent({ event: { ...event, isAdministrator: true } })).toThrow(/campos/);
  const remove = parseEncounterEvent({ event: { type: "remove-confirmed-movement-zone", zoneId: water.id } });
  expect(() => assertEncounterEventAuthorized({ ...auth, state: stored, event: remove })).not.toThrow();
  expect(applyEncounterEvent(stored, remove as Extract<typeof remove, { type: "remove-confirmed-movement-zone" }>).state.confirmedMovementZones).toEqual([]);
});
