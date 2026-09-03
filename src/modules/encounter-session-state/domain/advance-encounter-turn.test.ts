import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import { applySessionEvent, createSessionState } from "../../session-state";
import { advanceEncounterTurn } from "./advance-encounter-turn";

function createStartedEncounter() {
  let encounter = createEncounterState("encounter-1");
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "alice", label: "Alice", initiative: 20 },
  }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "bob", label: "Bob", initiative: 10 },
  }).state;
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function createSessionWithExtraEffort() {
  const withParticipant = applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "condition-alice",
      participantId: "alice",
      conditionId: "healthy",
      label: "Normal",
      components: ["condition"],
      duration: { kind: "rounds", remaining: 2 },
    },
  }).state;
  return applySessionEvent(withParticipant, {
    type: "use-extra-effort",
    participantId: "alice",
    turnKey: "round-1:alice",
    benefit: "bonus",
  }).state;
}

describe("advanceEncounterTurn", () => {
  it("applies pending fatigue at the participant's next turn", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithExtraEffort();

    const toBob = advanceEncounterTurn(encounter, session);
    expect(toBob.activeParticipantId).toBe("bob");
    expect(toBob.fatigueApplied).toBe(0);
    expect(toBob.session.participants.alice.extraEffort.pendingFatigue).toBe(1);

    const toAlice = advanceEncounterTurn(toBob.encounter, toBob.session);
    expect(toAlice.activeParticipantId).toBe("alice");
    expect(toAlice.fatigueApplied).toBe(1);
    expect(toAlice.session.participants.alice.fatigue).toBe(1);
    expect(toAlice.session.participants.alice.extraEffort.pendingFatigue).toBe(
      0,
    );
  });

  it("advances round durations only when the turn wraps the initiative order", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithExtraEffort();

    const toBob = advanceEncounterTurn(encounter, session);
    expect(toBob.roundAdvanced).toBe(false);
    expect(toBob.session.participants.alice.conditions[0].duration).toEqual({
      kind: "rounds",
      remaining: 2,
    });

    const toAlice = advanceEncounterTurn(toBob.encounter, toBob.session);
    expect(toAlice.roundAdvanced).toBe(true);
    expect(toAlice.encounter.round).toBe(2);
    expect(toAlice.session.participants.alice.conditions[0].duration).toEqual({
      kind: "rounds",
      remaining: 1,
    });

    const toBobAgain = advanceEncounterTurn(toAlice.encounter, toAlice.session);
    const toAliceAgain = advanceEncounterTurn(
      toBobAgain.encounter,
      toBobAgain.session,
    );
    expect(toAliceAgain.fatigueApplied).toBe(0);
    expect(toAliceAgain.session.participants.alice.conditions).toEqual([]);
  });

  it("allows an encounter to advance when the new participant has no session entry", () => {
    const encounter = createStartedEncounter();

    const result = advanceEncounterTurn(encounter, createSessionState());

    expect(result.activeParticipantId).toBe("bob");
    expect(result.fatigueApplied).toBe(0);
    expect(result.session).toEqual(createSessionState());
  });

  it("expires turn durations when the owning participant's turn ends", () => {
    const encounter = createStartedEncounter();
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "condition-bob",
        participantId: "bob",
        conditionId: "tonto",
        label: "Tonto",
        components: ["condition"],
        duration: { kind: "turns", remaining: 1 },
      },
    }).state;

    const toBob = advanceEncounterTurn(encounter, session);
    expect(toBob.session.participants.bob.conditions).toHaveLength(1);

    const toAlice = advanceEncounterTurn(toBob.encounter, toBob.session);
    expect(toAlice.session.participants.bob.conditions).toEqual([]);
  });

  it("does not mutate either aggregate", () => {
    const encounter = createStartedEncounter();
    const session = createSessionWithExtraEffort();
    const encounterBefore = structuredClone(encounter);
    const sessionBefore = structuredClone(session);

    advanceEncounterTurn(encounter, session);

    expect(encounter).toEqual(encounterBefore);
    expect(session).toEqual(sessionBefore);
  });
});
