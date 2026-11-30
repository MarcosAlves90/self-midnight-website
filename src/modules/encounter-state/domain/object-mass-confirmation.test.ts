import { expect, it } from "vitest";
import { parseEncounterEvent } from "@/app/api/encounters/encounter-api";
import { assertEncounterEventAuthorized } from "../application/encounter-event-policy";
import { applyEncounterEvent, createEncounterState } from "./encounter-state";

it("only accepts the encounter GM's explicit mass rank for an inanimate map token", () => {
  const base = createEncounterState("map");
  const object = applyEncounterEvent(base, { type: "add-participant",
    participant: { id: "box", kind: "object", label: "Caixa", initiative: 0 },
  }).state;
  const map = applyEncounterEvent(object, { type: "add-participant",
    participant: { id: "player", label: "Heroína", initiative: 1 },
  }).state;
  const add = { type: "confirm-inanimate-object-mass", participantId: "box", massRank: -4 } as const;
  const actor = { adminId: "gm", actorId: "gm", isAdministrator: true, participantUserIds: ["player"], state: map };
  expect(parseEncounterEvent({ event: add })).toEqual(add);
  expect(() => parseEncounterEvent({ event: { ...add, massRank: -4.5 } })).toThrow(/graduação/);
  expect(() => parseEncounterEvent({ event: { ...add, gmConfirmed: true } })).toThrow(/evento de massa/);
  expect(() => assertEncounterEventAuthorized({ ...actor, actorId: "player", event: add })).toThrow(/mestre/);
  expect(() => assertEncounterEventAuthorized({ ...actor, event: add })).not.toThrow();
  const measured = applyEncounterEvent(map, add);
  expect(measured.state.participants.box.objectMassRank).toBe(-4);
  expect(map.participants.box.objectMassRank).toBeUndefined();
  expect(applyEncounterEvent(measured.state, add).changed).toBe(false);
  expect(() => applyEncounterEvent(map, { ...add, participantId: "player" })).toThrow(/objeto/);
});
