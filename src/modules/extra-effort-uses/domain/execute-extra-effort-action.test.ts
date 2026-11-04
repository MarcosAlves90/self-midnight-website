import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import { applySessionEvent, createSessionState } from "../../session-state";
import { executeExtraEffortAction } from "./execute-extra-effort-action";
import type { EncounterState } from "../../encounter-state";
import type { SessionState } from "../../session-state";

function startedEncounter(): EncounterState {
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

function sessionWithVillain(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "record-damage",
    participantId: "villain-1",
    amount: 1,
  }).state;
}

function sessionWithHero(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "record-damage",
    participantId: "hero-1",
    amount: 1,
  }).state;
}

function sessionWithCondition(
  conditionId: string,
  label: string,
): SessionState {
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

describe("executeExtraEffortAction", () => {
  it.each([
    ["tonto", "Tonto", "dazed participant cannot gain an extra action"],
    ["atordoado", "Atordoado", "stunned participant cannot take any action"],
  ] as const)(
    "rejects the action benefit for %s before changing either state",
    (conditionId, label, message) => {
      const encounter = startedEncounter();
      const session = sessionWithCondition(conditionId, label);
      const beforeEncounter = structuredClone(encounter);
      const beforeSession = structuredClone(session);

      expect(() =>
        executeExtraEffortAction(encounter, session, {
          participantId: "hero-1",
          turnKey: "round-1:hero-1",
          actionType: "standard",
        }),
      ).toThrow(message);
      expect(session).toEqual(beforeSession);
      expect(encounter).toEqual(beforeEncounter);
    },
  );

  it.each(["standard", "move"] as const)(
    "grants one extra %s action and records pending fatigue",
    (actionType) => {
      const encounter = startedEncounter();
      const session = sessionWithHero();
      const beforeEncounter = structuredClone(encounter);
      const beforeSession = structuredClone(session);

      const result = executeExtraEffortAction(encounter, session, {
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        actionType,
      });

      expect(result.request).toEqual({
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        actionType,
      });
      expect(result.session.participants["hero-1"].extraEffort).toEqual({
        usedTurnKey: "round-1:hero-1",
        pendingFatigue: 1,
      });
      expect(result.session.participants["hero-1"].fatigue).toBe(0);
      expect(result.encounter.actionsByParticipant["hero-1"][actionType]).toBe(
        2,
      );
      expect(result.sessionEvent).toEqual({
        type: "use-extra-effort",
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        benefit: "action",
      });
      expect(result.encounterEvent).toEqual({
        type: "grant-action",
        participantId: "hero-1",
        actionType,
        source: "extra-effort",
      });
      expect(session).toEqual(beforeSession);
      expect(encounter).toEqual(beforeEncounter);
    },
  );

  it("rejects a second action benefit in the same turn before changing either state", () => {
    const first = executeExtraEffortAction(
      startedEncounter(),
      sessionWithHero(),
      {
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        actionType: "standard",
      },
    );
    const beforeEncounter = structuredClone(first.encounter);
    const beforeSession = structuredClone(first.session);

    expect(() =>
      executeExtraEffortAction(first.encounter, first.session, {
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        actionType: "move",
      }),
    ).toThrow("extra effort already used this turn");
    expect(first.encounter).toEqual(beforeEncounter);
    expect(first.session).toEqual(beforeSession);
  });

  it("does not expose the session change when the encounter rejects the participant", () => {
    const encounter = startedEncounter();
    const session = sessionWithVillain();
    const beforeEncounter = structuredClone(encounter);
    const beforeSession = structuredClone(session);

    expect(() =>
      executeExtraEffortAction(encounter, session, {
        participantId: "villain-1",
        turnKey: "round-1:villain-1",
        actionType: "standard",
      }),
    ).toThrow("only the active participant can receive an action");
    expect(session).toEqual(beforeSession);
    expect(encounter).toEqual(beforeEncounter);
  });
});
