import { describe, expect, it, vi } from "vitest";

import { createCharacterDefenseTarget, type AidRequest } from "../../combat-resolution";
import {
  applyEncounterEvent,
  createEncounterState,
  type EncounterState,
} from "../../encounter-state";
import {
  advanceSessionTurnDurations,
  applySessionEvent,
  consumeTemporaryModifiersForCheck,
  createSessionState,
  type SessionState,
} from "../../session-state";
import { executeAid, type AidExecutionRequest } from "./execute-aid";
import { executeAttack } from "./execute-attack";

const aid: AidRequest = {
  supporterId: "hero-1",
  allyId: "ally-1",
  targetId: "villain-1",
  modifiers: [{ label: "Ataque", value: 2 }],
};

function createStartedEncounter(): EncounterState {
  let state = createEncounterState("encounter-1");
  for (const participant of [
    { id: "hero-1", label: "Herói", initiative: 10 },
    { id: "ally-1", label: "Aliado", initiative: 5 },
    { id: "villain-1", label: "Vilão", initiative: 1 },
  ]) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant,
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function createSession(): SessionState {
  let state = createSessionState();
  for (const participantId of ["hero-1", "ally-1", "villain-1"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId,
      kind: "character",
    }).state;
  }
  return state;
}

function executionRequest(
  overrides: Partial<AidExecutionRequest> = {},
): AidExecutionRequest {
  return {
    aid,
    actionType: "standard",
    ...overrides,
  };
}

describe("Aid action execution", () => {
  it("consumes a standard action and grants +2 to the ally on success", () => {
    const result = executeAid(
      createStartedEncounter(),
      createSession(),
      executionRequest(),
      () => 8,
    );

    expect(result.resolution.bonus).toBe(2);
    expect(result.encounter.actionsByParticipant["hero-1"]).toEqual({
      standard: 0,
      move: 1,
      free: 1,
    });
    expect(result.session.participants["ally-1"].temporaryModifiers).toEqual([
      {
        id: "aid:ally-1:villain-1:1",
        participantId: "ally-1",
        label: "Auxílio",
        value: 2,
        appliesTo: ["ataque"],
        appliesToDescriptors: ["villain-1"],
        consumption: "next-applicable-check",
        duration: { kind: "turns", remaining: 1 },
        source: "aid",
      },
    ]);
    expect(result.events).toEqual([
      {
        type: "apply-temporary-modifier",
        modifier: expect.objectContaining({
          participantId: "ally-1",
          value: 2,
        }),
      },
    ]);
  });

  it("persists the actual +5 Aid and spends it only against the intended opponent", () => {
    const result = executeAid(
      createStartedEncounter(),
      createSession(),
      executionRequest(),
      () => 18,
    );

    expect(result.resolution.bonus).toBe(5);
    expect(result.events).toEqual([
      {
        type: "apply-temporary-modifier",
        modifier: expect.objectContaining({ value: 5, source: "aid" }),
      },
    ]);
    const wrongTarget = consumeTemporaryModifiersForCheck(
      result.session, "ally-1", "ataque", ["other-opponent"], "aid",
    );
    expect(wrongTarget.modifiers).toEqual([]);
    expect(wrongTarget.events).toEqual([]);
    const allyTurn = applyEncounterEvent(result.encounter, { type: "advance-turn" }).state;
    const attack = executeAttack(
      allyTurn,
      {
        actionType: "standard",
        attack: {
          attackerId: "ally-1",
          targetId: "villain-1",
          effectId: "strike-1",
          modifiers: [],
          targetDefense: { label: "Defense", value: 15, kind: "defesa" },
        },
      },
      () => 10,
      wrongTarget.state,
    );
    expect(attack.resolution.outcome).toBe("hit");
    expect(attack.resolution.check).toMatchObject({ total: 15, margin: 0 });
    expect(attack.session?.participants["ally-1"].temporaryModifiers).toEqual([]);
  });

  it("grants Defense against only the matching foe until the ally ends their turn", () => {
    const result = executeAid(createStartedEncounter(), createSession(),
      executionRequest({ benefit: "defense" }), () => 18);
    const target = (current: SessionState, opponentId: string, defense: "esquiva" | "fortitude" = "esquiva") =>
      createCharacterDefenseTarget({ character: { attributes: [] }, defense,
        session: current, participantId: "ally-1", opponentId });
    expect(target(result.session, "villain-1").value).toBe(15);
    expect(target(result.session, "another").value).toBe(10);
    expect(target(result.session, "villain-1", "fortitude").value).toBe(10);
    const supporterEnded = advanceSessionTurnDurations(result.session, "hero-1");
    expect(target(supporterEnded, "villain-1").value).toBe(15);
    const allyEnded = advanceSessionTurnDurations(supporterEnded, "ally-1");
    expect(target(allyEnded, "villain-1").value).toBe(10);
  });

  it("expires unused attack aid and rejects self-aid before the die is rolled", () => {
    const encounter = createStartedEncounter();
    const session = createSession();
    const die = vi.fn(() => 18);
    expect(() => executeAid(encounter, session, executionRequest({
      aid: { ...aid, allyId: aid.supporterId },
    }), die)).toThrow(/distinct/);
    expect(die).not.toHaveBeenCalled();
    const result = executeAid(encounter, session, executionRequest(), die);
    const after = advanceSessionTurnDurations(result.session, aid.allyId);
    expect(after.participants[aid.allyId].temporaryModifiers).toEqual([]);
  });

  it("applies Teamwork only to the supporter Aid check", () => {
    const result = executeAid(
      createStartedEncounter(),
      createSession(),
      executionRequest({
        aid: {
          ...aid,
          advantages: [
            {
              id: "adv-teamwork",
              advantageId: "trabalho_em_equipe",
              ranks: 1,
            },
          ],
        },
      }),
      () => 3,
    );

    expect(result.resolution.check.request.modifiers).toEqual([
      { label: "Ataque", value: 2 },
      { label: "Trabalho em equipe", value: 5 },
    ]);
    expect(result.resolution.bonus).toBe(2);
  });

  it("consumes the action but does not grant a bonus on failure", () => {
    const session = createSession();
    const result = executeAid(
      createStartedEncounter(),
      session,
      executionRequest(),
      () => 7,
    );

    expect(result.resolution.outcome).toBe("failure");
    expect(result.resolution.bonus).toBe(0);
    expect(result.events).toEqual([]);
    expect(result.session).toBe(session);
    expect(result.session.participants["ally-1"].temporaryModifiers).toEqual(
      [],
    );
  });

  it("rejects a missing ally before rolling and keeps both states unchanged", () => {
    const encounter = createStartedEncounter();
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero-1",
      kind: "character",
    }).state;
    const beforeEncounter = structuredClone(encounter);
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executeAid(encounter, session, executionRequest(), rollD20),
    ).toThrow("aid ally must be a session participant");
    expect(rollD20).not.toHaveBeenCalled();
    expect(encounter).toEqual(beforeEncounter);
  });

  it("chooses a unique modifier id when a previous Aid modifier exists", () => {
    const session = applySessionEvent(createSession(), {
      type: "apply-temporary-modifier",
      modifier: {
        id: "aid:ally-1:villain-1:1",
        participantId: "ally-1",
        label: "Auxílio anterior",
        value: 2,
        appliesTo: ["ataque"],
        appliesToDescriptors: ["villain-1"],
        consumption: "next-applicable-check",
        source: "aid",
      },
    }).state;

    const result = executeAid(
      createStartedEncounter(),
      session,
      executionRequest(),
      () => 8,
    );

    expect(result.session.participants["ally-1"].temporaryModifiers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "aid:ally-1:villain-1:1" }),
        expect.objectContaining({ id: "aid:ally-1:villain-1:2" }),
      ]),
    );
  });
});
