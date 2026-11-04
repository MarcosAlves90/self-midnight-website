import { describe, expect, it } from "vitest";
import { applyEncounterEvent, createEncounterState } from "./encounter-state";
import {
  createCharacterEncounterParticipantId,
  getActiveEncounterParticipantIdForUser,
  getEncounterParticipantUserId,
} from "./participant-identity";

describe("encounter participant identity", () => {
  it("creates stable distinct keys for different character sheets", () => {
    expect(
      createCharacterEncounterParticipantId("user-1", "character-a"),
    ).toBe(
      createCharacterEncounterParticipantId(" user-1 ", " character-a "),
    );
    expect(
      createCharacterEncounterParticipantId("user-1", "character-a"),
    ).not.toBe(createCharacterEncounterParticipantId("user-1", "character-b"));
  });

  it("falls back to the persisted participant id for legacy state", () => {
    expect(getEncounterParticipantUserId({ id: "legacy-user" })).toBe(
      "legacy-user",
    );
  });

  it("does not treat an accountless object id as an owning account", () => {
    expect(
      getEncounterParticipantUserId({ id: "object-wall", kind: "object" }),
    ).toBe("");
  });

  it("resolves the active opaque participant by its owning account", () => {
    const participantId = createCharacterEncounterParticipantId(
      "user-1",
      "character-a",
    );
    let state = createEncounterState("encounter-1");
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id: participantId,
        userId: "user-1",
        label: "Hero A",
        initiative: 10,
      },
    }).state;
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id: "user-2",
        label: "Hero B",
        initiative: 5,
      },
    }).state;
    state = applyEncounterEvent(state, { type: "start-encounter" }).state;

    expect(getActiveEncounterParticipantIdForUser(state, "user-1")).toBe(
      participantId,
    );
    expect(getActiveEncounterParticipantIdForUser(state, "user-2")).toBeNull();
  });
});
