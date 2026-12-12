import { describe, expect, it } from "vitest";
import { createEncounterState, type EncounterEventCommand } from "@/modules/encounter-state";
import { assertEncounterEventAuthorized } from "@/modules/encounter-state/application/encounter-event-policy";
import { parseEncounterEvent } from "./encounter-api";

const cases: EncounterEventCommand[] = [
  { type: "move-vehicle", participantId: "guest", mode: "ground", position: { x: 5, y: 0 }, expectedVersion: 4 },
  { type: "board-vehicle", passengerId: "guest", vehicleParticipantId: "other", expectedVersion: 4 },
  { type: "leave-vehicle", passengerId: "guest", expectedVersion: 4 },
  { type: "resolve-vehicle-pursuit", pursuerParticipantId: "guest", pursuedParticipantId: "other", expectedVersion: 4 },
];
const state = {
  ...createEncounterState("fictional-test-table"), started: true, activeParticipantId: "guest",
  participants: {
    guest: { id: "guest", userId: "guest-owner", characterId: "guest-sheet", label: "Convidado", initiative: 10 },
    other: { id: "other", userId: "other-owner", characterId: "other-sheet", label: "Outro", initiative: 5 },
  },
};
const ctx = { tabletop: true, actorId: "site-gm", isAdministrator: true, adminId: "host",
  participantUserIds: ["other-owner"], state };

describe("scoped vehicle commands", () => {
  it.each(cases)("authorizes $type only for the verified active sheet, keeping legacy owner parsing", (event) => {
    expect(parseEncounterEvent({ event })).toEqual(event);
    const { expectedVersion: _, ...legacy } = event as typeof cases[number] & { expectedVersion?: number };
    expect(parseEncounterEvent({ event: legacy })).toEqual(legacy);
    expect(() => assertEncounterEventAuthorized({ ...ctx, event })).toThrow();
    expect(() => assertEncounterEventAuthorized({ ...ctx, event, gmActiveSheetParticipantId: "guest" })).not.toThrow();
    expect(() => assertEncounterEventAuthorized({ ...ctx, event, gmActiveSheetParticipantId: "other" })).toThrow();
    expect(() => assertEncounterEventAuthorized({ ...ctx, event, gmActiveSheetParticipantId: "guest",
      state: { ...state, activeParticipantId: "other" },
    })).toThrow();
  });
  it("scopes an alternate vehicle request to the selected eligible sheet even outside its turn", () => {
    const event = parseEncounterEvent({ event: { type: "deploy-alternate-vehicle", participantId: "guest",
      assetId: "frozen-alternate", expectedVersion: 4 } });
    expect(event).toMatchObject({ type: "deploy-alternate-vehicle", participantId: "guest", expectedVersion: 4 });
    const outOfTurn = { ...ctx, state: { ...state, activeParticipantId: "other" } };
    expect(() => assertEncounterEventAuthorized({ ...outOfTurn, event })).toThrow();
    expect(() => assertEncounterEventAuthorized({ ...outOfTurn, event,
      gmReactionSheetParticipantId: "guest" })).not.toThrow();
    expect(() => assertEncounterEventAuthorized({ ...outOfTurn, event,
      gmReactionSheetParticipantId: "other" })).toThrow();
  });
  it("does not accept client pursuit dice on the scoped command", () => {
    expect(() => parseEncounterEvent({ event: { ...cases[3], d20Rolls: [20, 1, 20] } })).toThrow();
  });
});
