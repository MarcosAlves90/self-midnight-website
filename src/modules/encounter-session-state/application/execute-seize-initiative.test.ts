import { describe, expect, it } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
  startEncounterStateWithInitiative,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { executeSeizeInitiative } from "./execute-seize-initiative";

const participantId = "user-1:character-1";

function createEncounter({ eligible = true, started = false } = {}) {
  let encounter = createEncounterState("scene-1");
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: {
      id: participantId,
      userId: "user-1",
      characterId: "character-1",
      label: "Hero",
      initiative: 0,
      initiativeProfile: {
        id: participantId,
        agility: 2,
        dodge: 5,
        awareness: 2,
        improvedInitiativeRanks: 0,
      },
      ...(eligible ? { canSeizeInitiative: true } : {}),
    },
  }).state;
  return started
    ? startEncounterStateWithInitiative(encounter, () => 10).state
    : encounter;
}

function createSession(withPoint = true) {
  let session = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId,
    kind: "character",
  }).state;
  if (!withPoint) {
    session = applySessionEvent(session, {
      type: "spend-hero-point",
      participantId,
      purpose: "reroll",
    }).state;
  }
  return session;
}

describe("executeSeizeInitiative", () => {
  it("atomically elects the owner and spends one Hero Point", () => {
    const encounter = createEncounter();
    const session = createSession();
    const result = executeSeizeInitiative(encounter, session, {
      participantId,
    });

    expect(
      result.encounter.participants[participantId].seizeInitiativeUsed,
    ).toBe(true);
    expect(result.session.participants[participantId].heroPoints).toBe(0);
    expect(result.events[1]).toEqual({
      type: "spend-hero-point",
      participantId,
      purpose: "seize-initiative",
    });
    expect(encounter.participants[participantId].seizeInitiativeUsed).toBe(
      undefined,
    );
    expect(session.participants[participantId].heroPoints).toBe(1);
  });

  it("does not elect when the Hero Point balance is empty", () => {
    const encounter = createEncounter();
    const session = createSession(false);

    expect(() =>
      executeSeizeInitiative(encounter, session, { participantId }),
    ).toThrow(/hero points balance is empty/i);
    expect(encounter.participants[participantId].seizeInitiativeUsed).toBe(
      undefined,
    );
    expect(session.participants[participantId].heroPoints).toBe(0);
  });

  it("rejects repeated, ineligible, and late elections", () => {
    const encounter = createEncounter();
    const session = createSession();
    const first = executeSeizeInitiative(encounter, session, { participantId });

    expect(() =>
      executeSeizeInitiative(first.encounter, first.session, { participantId }),
    ).toThrow(/already used/i);
    expect(() =>
      executeSeizeInitiative(createEncounter({ eligible: false }), session, {
        participantId,
      }),
    ).toThrow(/does not have Seize Initiative/i);
    expect(() =>
      executeSeizeInitiative(createEncounter({ started: true }), session, {
        participantId,
      }),
    ).toThrow(/before combat starts/i);
  });
});
