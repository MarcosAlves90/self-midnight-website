import { describe, expect, it } from "vitest";

import { applyEncounterEvent, createEncounterState } from "./encounter-state";
import {
  applyAuthorizedHomingLockBreak,
  createAuthorizedHomingLockBreakEvent,
} from "./homing-lock-break";

const observation = {
  observerId: "gm-1",
  reason: "countered" as const,
  occurrences: [
    {
      kind: "single" as const,
      scheduleId: "schedule-1",
      occurrenceId: "schedule-1@2:alice",
    },
  ],
};

describe("authorized Homing lock break command", () => {
  it("creates a replayable event with a defensive observation copy", () => {
    const event = createAuthorizedHomingLockBreakEvent(observation, {
      authorizedObserverIds: ["gm-1"],
    });

    expect(event).toEqual({
      type: "break-homing-locks",
      observation,
    });
    expect(event.observation).not.toBe(observation);
    expect(event.observation.occurrences).not.toBe(observation.occurrences);

    const state = applyEncounterEvent(createEncounterState("scene-1"), {
      type: "add-participant",
      participant: { id: "alice", label: "Alice", initiative: 10 },
    }).state;
    const startedState = applyEncounterEvent(state, {
      type: "start-encounter",
    }).state;
    expect(
      applyAuthorizedHomingLockBreak(startedState, observation, {
        authorizedObserverIds: ["gm-1"],
      }),
    ).toEqual(applyEncounterEvent(startedState, event));
  });

  it("rejects an unauthorized observation before creating a command", () => {
    expect(() =>
      createAuthorizedHomingLockBreakEvent(observation, {
        authorizedObserverIds: ["other-gm"],
      }),
    ).toThrow("homing lock break observer is not authorized");
  });
});
