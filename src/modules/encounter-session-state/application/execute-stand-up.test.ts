import { describe, expect, it, vi } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
  startEncounterStateWithInitiative,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { executeDropProne } from "./execute-drop-prone";
import { executeStandUp } from "./execute-stand-up";

const participantId = "user-1:character-1";
const standUpProfile = {
  agility: 2,
  acrobatics: { ranks: 6 },
};

function createEncounter({
  started = true,
  profile = true,
  instantUp = false,
  object = false,
} = {}) {
  let encounter = createEncounterState("stand-up-scene");
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: {
      id: participantId,
      userId: "user-1",
      ...(object
        ? { kind: "object" as const }
        : { characterId: "character-1" }),
      label: "Hero",
      initiative: 10,
      ...(profile ? { standUpProfile } : {}),
      ...(instantUp ? { canStandUpInstantly: true as const } : {}),
    },
  }).state;
  return started
    ? startEncounterStateWithInitiative(encounter, () => 10).state
    : encounter;
}

function createSession(
  conditionIds: readonly string[] = ["caido", "prone", "fatigado"],
) {
  let session = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId,
    kind: "character",
  }).state;
  for (const [index, conditionId] of conditionIds.entries()) {
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: `condition-${index}`,
        participantId,
        conditionId,
        label: conditionId,
        components: ["condition"],
      },
    }).state;
  }
  return session;
}

describe("executeStandUp", () => {
  it("spends one move action and clears both prone aliases atomically", () => {
    const encounter = createEncounter();
    const session = createSession();

    const result = executeStandUp(encounter, session, {
      participantId,
      method: "move",
    });

    expect(result.encounter.actionsByParticipant[participantId].move).toBe(0);
    expect(result.session.participants[participantId].conditions).toEqual([
      expect.objectContaining({ conditionId: "fatigado" }),
    ]);
    expect(encounter.actionsByParticipant[participantId].move).toBe(1);
    expect(session.participants[participantId].conditions).toHaveLength(3);
  });

  it("allows a trained Acrobatics DC 20 stand as a free action", () => {
    const encounter = createEncounter();
    const session = createSession();

    const result = executeStandUp(
      encounter,
      session,
      { participantId, method: "acrobatics" },
      () => 12,
    );

    expect(result.check).toMatchObject({
      outcome: "success",
      difficultyClass: 20,
      d20: 12,
      modifierTotal: 8,
      total: 20,
    });
    expect(result.encounter.actionsByParticipant[participantId].move).toBe(1);
    expect(result.session.participants[participantId].conditions).toEqual([
      expect.objectContaining({ conditionId: "fatigado" }),
    ]);
  });

  it("preserves both states when the free Acrobatics check fails", () => {
    const encounter = createEncounter();
    const session = createSession();

    const result = executeStandUp(
      encounter,
      session,
      { participantId, method: "acrobatics" },
      () => 11,
    );

    expect(result.check).toMatchObject({
      outcome: "failure",
      difficultyClass: 20,
      d20: 11,
      modifierTotal: 8,
      total: 19,
    });
    expect(result.encounter).toEqual(encounter);
    expect(result.session).toEqual(session);
  });

  it("uses Instant Up without a check or action expenditure", () => {
    const encounter = createEncounter({ instantUp: true });
    const session = createSession();
    const roller = vi.fn(() => 1);

    const result = executeStandUp(
      encounter,
      session,
      { participantId, method: "instant-up" },
      roller,
    );

    expect(roller).not.toHaveBeenCalled();
    expect(result.check).toBeUndefined();
    expect(result.encounter.actionsByParticipant[participantId].move).toBe(1);
    expect(result.session.participants[participantId].conditions).toEqual([
      expect.objectContaining({ conditionId: "fatigado" }),
    ]);
  });

  it("rejects unavailable, ineligible, and malformed standing requests", () => {
    const session = createSession();

    expect(() =>
      executeStandUp(createEncounter({ profile: false }), session, {
        participantId,
        method: "acrobatics",
      }),
    ).toThrow(/Acrobatics|profile/i);
    expect(() =>
      executeStandUp(createEncounter(), session, {
        participantId,
        method: "instant-up",
      }),
    ).toThrow(/Instant Up/i);
    expect(() =>
      executeStandUp(createEncounter(), createSession([]), {
        participantId,
        method: "move",
      }),
    ).toThrow(/prone|caido|caído/i);
    expect(() =>
      executeStandUp(createEncounter({ started: false }), session, {
        participantId,
        method: "move",
      }),
    ).toThrow(/started/i);
    expect(() =>
      executeStandUp(createEncounter(), session, {
        participantId,
        method: "teleport" as never,
      }),
    ).toThrow(/method|stand-up request/i);
  });

  it("leaves state unchanged when the move action is unavailable", () => {
    let encounter = createEncounter();
    encounter = applyEncounterEvent(encounter, {
      type: "spend-action",
      participantId,
      actionType: "move",
    }).state;
    const session = createSession();

    expect(() =>
      executeStandUp(encounter, session, {
        participantId,
        method: "move",
      }),
    ).toThrow(/move action has no remaining balance/i);
    expect(encounter.actionsByParticipant[participantId].move).toBe(0);
    expect(session.participants[participantId].conditions).toHaveLength(3);
  });
});

describe("executeDropProne", () => {
  it("preserves the Free budget, initiative and other conditions; Stand removes only Prone", () => {
    const encounter = createEncounter();
    const oldSession = createSession(["fatigado"]);
    const result = executeDropProne(encounter, oldSession, participantId);

    expect(result.encounter).toBe(encounter);
    expect(oldSession.participants[participantId].conditions).toHaveLength(1);
    expect(result.session.participants[participantId].conditions).toMatchObject(
      [
        { conditionId: "fatigado" },
        {
          conditionId: "prone",
          source: "drop-prone",
          duration: { kind: "until-recovery" },
        },
      ],
    );
    expect(() =>
      executeDropProne(encounter, result.session, participantId),
    ).toThrow(/já está Caído/);

    const standing = executeStandUp(result.encounter, result.session, {
      participantId,
      method: "move",
    });
    expect(standing.encounter.actionsByParticipant[participantId].move).toBe(0);
    expect(
      standing.session.participants[participantId].conditions,
    ).toMatchObject([{ conditionId: "fatigado" }]);
  });

  it.each([
    "atordoado",
    "paralisado",
    "incapacitado",
    "asleep",
    "surpreso",
    "entranced",
    "transe",
    "compulsao",
    "controlled",
  ])(
    "blocks the physical action when its active participant is %s",
    (condition) => {
      expect(() =>
        executeDropProne(
          createEncounter(),
          createSession([condition]),
          participantId,
        ),
      ).toThrow(/não pode escolher/);
    },
  );

  it("rejects object and out-of-turn actors and leaves Dazed free actions available", () => {
    expect(() =>
      executeDropProne(
        createEncounter({ started: false }),
        createSession([]),
        participantId,
      ),
    ).toThrow(/próprio turno/);
    expect(() =>
      executeDropProne(createEncounter(), createSession([]), "other"),
    ).toThrow(/próprio turno/);
    const objectSession = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId,
      kind: "object",
    }).state;
    expect(() =>
      executeDropProne(createEncounter(), objectSession, participantId),
    ).toThrow(/participante personagem/);
    expect(
      executeDropProne(
        createEncounter(),
        createSession(["tonto"]),
        participantId,
      ).session.participants[participantId].conditions,
    ).toMatchObject([{ conditionId: "tonto" }, { conditionId: "prone" }]);
  });
});
