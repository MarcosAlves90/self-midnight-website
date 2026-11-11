import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import { consumeEncounterAction } from "../../combat-actions";
import { applySessionEvent, createSessionState } from "../../session-state";
import { executeExtraEffortAttack } from "./execute-extra-effort-attack";
import type { EncounterState } from "../../encounter-state";
import type { SessionState } from "../../session-state";
import type { ExtraEffortAttackRequest } from "./types";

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

const request: ExtraEffortAttackRequest = {
  extraEffort: {
    participantId: "hero-1",
    turnKey: "round-1:hero-1",
    checkKind: "ataque",
    mode: "circumstance",
  },
  attack: {
    actionType: "standard",
    attack: {
      attackerId: "hero-1",
      targetId: "villain-1",
      effectId: "strike-1",
      modifiers: [{ label: "Ataque", value: 2 }],
      targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
    },
  },
};

describe("executeExtraEffortAttack", () => {
  it("adds the extra-effort bonus to the real attack and consumes its action", () => {
    const encounter = startedEncounter();
    const session = sessionWithHero();
    const beforeEncounter = structuredClone(encounter);
    const beforeSession = structuredClone(session);

    const result = executeExtraEffortAttack(
      encounter,
      session,
      request,
      () => 11,
    );

    expect(result.attack.request.attack.modifiers).toEqual([
      { label: "Ataque", value: 2 },
      { label: "Esforço extra", value: 2 },
    ]);
    expect(result.attack.resolution.check.total).toBe(15);
    expect(result.attack.resolution.outcome).toBe("hit");
    expect(
      result.attack.encounter.actionsByParticipant["hero-1"].standard,
    ).toBe(0);
    expect(
      result.session.participants["hero-1"].extraEffort.pendingFatigue,
    ).toBe(1);
    expect(encounter).toEqual(beforeEncounter);
    expect(session).toEqual(beforeSession);
    expect(request.attack.attack.modifiers).toEqual([
      { label: "Ataque", value: 2 },
    ]);
  });

  it("rejects a participant/attacker mismatch before consuming effort", () => {
    const encounter = startedEncounter();
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortAttack(encounter, session, {
        ...request,
        extraEffort: { ...request.extraEffort, participantId: "hero-2" },
      }),
    ).toThrow("extra-effort attack participant must match attacker");
    expect(session).toEqual(before);
  });

  it("rejects a repeated effort use before rolling", () => {
    const first = executeExtraEffortAttack(
      startedEncounter(),
      sessionWithHero(),
      request,
      () => 11,
    );
    const roller = vi.fn(() => 20);
    const before = structuredClone(first.session);

    expect(() =>
      executeExtraEffortAttack(first.encounter, first.session, request, roller),
    ).toThrow("extra effort already used this turn");
    expect(roller).not.toHaveBeenCalled();
    expect(first.session).toEqual(before);
  });

  it("does not expose the session consumption when the action has no balance", () => {
    const encounter = consumeEncounterAction(
      startedEncounter(),
      "hero-1",
      "standard",
    ).encounter;
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortAttack(encounter, session, request, () => 11),
    ).toThrow("standard action has no remaining balance");
    expect(session).toEqual(before);
  });

  it.each([
    [
      "tonto",
      "Tonto",
      "move",
      "dazed participant cannot take move or full action",
    ],
    [
      "tonto",
      "Tonto",
      "full",
      "dazed participant cannot take move or full action",
    ],
    [
      "atordoado",
      "Atordoado",
      "standard",
      "stunned participant cannot take any action",
    ],
  ] as const)(
    "applies %s restriction before executing %s",
    (conditionId, label, actionType, message) => {
      const session = sessionWithCondition(conditionId, label);
      const before = structuredClone(session);
      const roller = vi.fn(() => 20);

      expect(() =>
        executeExtraEffortAttack(
          startedEncounter(),
          session,
          {
            ...request,
            attack: { ...request.attack, actionType },
          },
          roller,
        ),
      ).toThrow(message);
      expect(roller).not.toHaveBeenCalled();
      expect(session).toEqual(before);
    },
  );
});
