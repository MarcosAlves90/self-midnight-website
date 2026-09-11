import { describe, expect, it } from "vitest";
import {
  parseCreateEncounterInput,
  parseEncounterEvent,
} from "./encounter-api";

describe("encounter API input", () => {
  it("accepts a bounded participant configuration", () => {
    expect(
      parseCreateEncounterInput({
        title: " Cena ",
        participants: [{ userId: "user-1", label: " Um ", initiative: 10 }],
      }),
    ).toEqual({
      title: "Cena",
      participants: [{ userId: "user-1", label: "Um", initiative: 10 }],
    });
  });

  it("rejects malformed participants and unknown events", () => {
    expect(() =>
      parseCreateEncounterInput({
        title: "Cena",
        participants: [{ userId: "user-1", label: "Um", initiative: 1.5 }],
      }),
    ).toThrow("iniciativa");
    expect(() =>
      parseEncounterEvent({ event: { type: "replace-state" } }),
    ).toThrow("evento");
  });

  it("keeps the event payload explicit", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "spend-action",
          participantId: "user-1",
          actionType: "standard",
        },
      }),
    ).toEqual({
      type: "spend-action",
      participantId: "user-1",
      actionType: "standard",
    });
  });

  it("strictly parses and normalizes spatial position events", () => {
    expect(
      parseEncounterEvent({
        event: {
          type: "set-position",
          participantId: " user-1 ",
          position: { x: 30, y: -15 },
        },
      }),
    ).toEqual({
      type: "set-position",
      participantId: "user-1",
      position: { x: 30, y: -15 },
    });
    expect(
      parseEncounterEvent({
        event: {
          type: "set-position",
          participantId: "user-1",
          position: null,
        },
      }),
    ).toEqual({
      type: "set-position",
      participantId: "user-1",
      position: null,
    });
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "set-position",
          participantId: "user-1",
          position: { x: 1.5, y: 0 },
        },
      }),
    ).toThrow("x");
    expect(() =>
      parseEncounterEvent({
        event: {
          type: "set-position",
          participantId: "user-1",
          position: { x: 0, y: 0, z: 1 },
        },
      }),
    ).toThrow("posição");
  });
});
