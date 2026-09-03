import { describe, expect, it } from "vitest";

import { applyEncounterEvent, createEncounterState } from "../encounter-state";
import { applySessionEvent, createSessionState } from "../session-state";
import {
  executeExtraEffortAction,
  executeExtraEffortBonus,
  executeExtraEffortReroll,
} from ".";
import type {
  ExtraEffortActionRequest,
  ExtraEffortBonusRequest,
  ExtraEffortRerollRequest,
} from ".";
import { resolveCheck } from "../check-resolution";

describe("extra-effort-uses public barrel", () => {
  it("exports the action benefit operation and request contract", () => {
    let encounter = createEncounterState("encounter-1");
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant: { id: "hero-1", label: "Herói", initiative: 10 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "start-encounter",
    }).state;
    const request: ExtraEffortActionRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      actionType: "move",
    };
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;

    const result = executeExtraEffortAction(
      encounter,
      session,
      request,
    );

    expect(result.encounter.actionsByParticipant["hero-1"].move).toBe(2);
  });

  it("exports the reroll benefit operation and request contract", () => {
    const session = {
      participants: {
        "hero-1": {
          conditions: [],
          damage: 0,
          fatigue: 0,
          heroPoints: 1,
          extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
          temporaryModifiers: [],
        },
      },
    };
    const request: ExtraEffortRerollRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      previous: resolveCheck({
        kind: "pericia",
        d20: 4,
        modifiers: [],
        target: { label: "CD", value: 10, kind: "cd" },
      }),
    };

    const result = executeExtraEffortReroll(session, request, () => 12);

    expect(result.rerolledD20).toBe(12);
    expect(result.session.participants["hero-1"].extraEffort.pendingFatigue).toBe(
      1,
    );
  });

  it("exports the bonus benefit operation and returns a check modifier", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    const request: ExtraEffortBonusRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      checkKind: "ataque",
      mode: "increase-bonus",
      currentValue: 2,
    };

    const result = executeExtraEffortBonus(session, request);

    expect(result.checkKind).toBe("ataque");
    expect(result.modifier).toEqual({
      label: "Esforço extra",
      value: 3,
    });
  });
});
