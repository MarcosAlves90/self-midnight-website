import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type {
  EncounterActionType,
  EncounterState,
} from "../../encounter-state";
import { applySessionEvent, createSessionState } from "../../session-state";
import { consumeEncounterAction } from "./consume-encounter-action";

function startedEncounter(): EncounterState {
  let state = createEncounterState("encounter-1");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function stunnedSession() {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "stunned-1",
      participantId: "hero-1",
      conditionId: "atordoado",
      label: "Atordoado",
      components: ["action"],
    },
  }).state;
}

describe("encounter action consumption", () => {
  it.each(["standard", "move", "full", "free", "reaction"] as const)(
    "rejects %s for an Atordoado participant before changing the encounter",
    (actionType: EncounterActionType) => {
      const encounter = startedEncounter();
      const before = structuredClone(encounter);

      expect(() =>
        consumeEncounterAction(
          encounter,
          "hero-1",
          actionType,
          stunnedSession(),
        ),
      ).toThrow("stunned participant cannot take any action");
      expect(encounter).toEqual(before);
    },
  );
});
