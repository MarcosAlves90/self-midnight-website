import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import { applySessionEvent, createSessionState } from "../../session-state";
import {
  convertEncounterAction,
  type ConvertEncounterActionRequest,
} from "./convert-encounter-action";

function startedEncounter(): EncounterState {
  let state = createEncounterState("encounter-1");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function sessionWithCondition(conditionId: string, label: string) {
  return applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: `${conditionId}-1`,
      participantId: "hero-1",
      conditionId,
      label,
      components: ["action"],
    },
  }).state;
}

const request: ConvertEncounterActionRequest = {
  participantId: "hero-1",
  from: "standard",
  to: "move",
};

describe("contextual encounter action conversion", () => {
  it("allows Tonto to use its standard action as movement", () => {
    const result = convertEncounterAction(
      startedEncounter(),
      sessionWithCondition("tonto", "Tonto"),
      request,
    );

    expect(result.event).toEqual({
      type: "convert-action",
      participantId: "hero-1",
      from: "standard",
      to: "move",
    });
    expect(result.encounter.actionsByParticipant["hero-1"]).toEqual({
      standard: 0,
      move: 2,
      free: 1,
    });
  });

  it("rejects conversion for Atordoado before changing either state", () => {
    const encounter = startedEncounter();
    const session = sessionWithCondition("atordoado", "Atordoado");
    const encounterBefore = structuredClone(encounter);
    const sessionBefore = structuredClone(session);

    expect(() => convertEncounterAction(encounter, session, request)).toThrow(
      "stunned participant cannot convert an action",
    );
    expect(encounter).toEqual(encounterBefore);
    expect(session).toEqual(sessionBefore);
  });
});
