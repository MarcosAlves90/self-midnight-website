import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import { recordContactOccurrence } from "./record-contact";

function createStartedEncounter(): EncounterState {
  let state = createEncounterState("encounter-1");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "villain-1", label: "Vilão", initiative: 5 },
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function contactRequest() {
  return {
    sourceId: "hero-1",
    targetId: "villain-1",
    reactionTriggerId: "touch-1",
  };
}

describe("recordContactOccurrence", () => {
  it("records a touched occurrence for the contact target", () => {
    const encounter = createStartedEncounter();

    const result = recordContactOccurrence(encounter, contactRequest());

    expect(result.emittedReactionTrigger).toEqual({
      id: "touch-1",
      kind: "touched",
      participantId: "villain-1",
      sourceParticipantId: "hero-1",
    });
    expect(result.encounter.reactionTriggersById).toEqual({
      "touch-1": result.emittedReactionTrigger,
    });
    expect(result.event).toEqual({
      type: "record-reaction-trigger",
      trigger: result.emittedReactionTrigger,
    });
  });

  it("does not consume encounter actions", () => {
    const encounter = createStartedEncounter();

    const result = recordContactOccurrence(encounter, contactRequest());

    expect(result.encounter.actionsByParticipant).toEqual(
      encounter.actionsByParticipant,
    );
  });

  it("keeps the input encounter immutable", () => {
    const encounter = createStartedEncounter();
    const before = structuredClone(encounter);

    recordContactOccurrence(encounter, contactRequest());

    expect(encounter).toEqual(before);
  });

  it.each([
    [
      "sourceId",
      { sourceId: "missing-1" },
      "contact source participant was not found",
    ],
    [
      "targetId",
      { targetId: "missing-1" },
      "contact target participant was not found",
    ],
  ] as const)(
    "rejects a missing %s before changing state",
    (_field, override, message) => {
      const encounter = createStartedEncounter();
      const before = structuredClone(encounter);

      expect(() =>
        recordContactOccurrence(encounter, {
          ...contactRequest(),
          ...override,
        }),
      ).toThrow(message);
      expect(encounter).toEqual(before);
    },
  );

  it("rejects contact outside a started encounter", () => {
    const encounter = createEncounterState("encounter-1");

    expect(() => recordContactOccurrence(encounter, contactRequest())).toThrow(
      "encounter must be started before recording a reaction trigger",
    );
  });

  it("rejects an empty correlation id before applying the event", () => {
    const encounter = createStartedEncounter();
    const before = structuredClone(encounter);

    expect(() =>
      recordContactOccurrence(encounter, {
        ...contactRequest(),
        reactionTriggerId: "  ",
      }),
    ).toThrow("contact reaction trigger id must not be empty");
    expect(encounter).toEqual(before);
  });

  it("rejects a duplicate correlation id through the encounter reducer", () => {
    const encounter = recordContactOccurrence(
      createStartedEncounter(),
      contactRequest(),
    ).encounter;

    expect(() => recordContactOccurrence(encounter, contactRequest())).toThrow(
      "reaction trigger id is already recorded",
    );
  });
});
