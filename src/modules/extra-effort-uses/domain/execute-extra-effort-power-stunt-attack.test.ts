import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import { applySessionEvent, createSessionState } from "../../session-state";
import type { SessionState } from "../../session-state";
import type { Effect, Power } from "../../powers";
import { executeExtraEffortPowerStuntAttack } from "./execute-extra-effort-power-stunt-attack";
import type { ExtraEffortPowerStuntAttackRequest } from "./types";

const alternativeEffect: Effect = {
  id: "damage-1",
  name: "Dano",
  baseCost: 2,
  description: "Energia concentrada.",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const alternative: Power = {
  id: "power-1-alt",
  name: "Rajada alternativa",
  effects: [alternativeEffect],
  rank: 10,
  descriptors: ["energia"],
  modifiers: [],
};

const power: Power = {
  id: "power-1",
  name: "Rajada",
  effects: [
    {
      id: "strike-1",
      name: "Golpe",
      baseCost: 2,
      description: "Golpe base.",
      category: "ataque",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
  rank: 10,
  descriptors: ["energia"],
  modifiers: [],
  alternatives: [alternative],
};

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

const request: ExtraEffortPowerStuntAttackRequest = {
  participantId: "hero-1",
  turnKey: "round-1:hero-1",
  alternativePowerId: "power-1-alt",
  alternativeEffectId: "damage-1",
  use: {
    power,
    actorId: "hero-1",
    targetId: "villain-1",
    rule: { effectId: "damage-1", actionType: "standard" },
    modifiers: [{ label: "Ataque", value: 2 }],
    targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
  },
};

describe("executeExtraEffortPowerStuntAttack", () => {
  it("executes the declared alternative through the attack engine", () => {
    const session = sessionWithHero();
    const beforePower = structuredClone(power);
    const beforeRequest = structuredClone(request);

    const result = executeExtraEffortPowerStuntAttack(
      startedEncounter(),
      session,
      request,
      () => 13,
    );

    expect(result.power.alternative.id).toBe("power-1-alt");
    expect(result.attack.powerId).toBe("power-1-alt");
    expect(result.attack.effectId).toBe("damage-1");
    expect(result.attack.execution.resolution.outcome).toBe("hit");
    expect(
      result.attack.execution.encounter.actionsByParticipant["hero-1"].standard,
    ).toBe(0);
    expect(
      result.session.participants["hero-1"].extraEffort.pendingFatigue,
    ).toBe(1);
    expect(power).toEqual(beforePower);
    expect(request).toEqual(beforeRequest);
  });

  it("rejects an actor mismatch before consuming effort or rolling", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);
    const roller = vi.fn(() => 11);

    expect(() =>
      executeExtraEffortPowerStuntAttack(
        startedEncounter(),
        session,
        { ...request, participantId: "hero-2" },
        roller,
      ),
    ).toThrow("extra-effort power stunt attack participant must match actor");
    expect(roller).not.toHaveBeenCalled();
    expect(session).toEqual(before);
  });

  it("rejects an effect mismatch before consuming effort", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortPowerStuntAttack(startedEncounter(), session, {
        ...request,
        use: {
          ...request.use,
          rule: { ...request.use.rule, effectId: "strike-1" },
        },
      }),
    ).toThrow("extra-effort power stunt effect must match attack effect");
    expect(session).toEqual(before);
  });

  it("rejects a repeated stunt before rolling", () => {
    const first = executeExtraEffortPowerStuntAttack(
      startedEncounter(),
      sessionWithHero(),
      request,
      () => 11,
    );
    const roller = vi.fn(() => 20);
    const before = structuredClone(first.session);

    expect(() =>
      executeExtraEffortPowerStuntAttack(
        first.encounter,
        first.session,
        request,
        roller,
      ),
    ).toThrow("extra effort already used this turn");
    expect(roller).not.toHaveBeenCalled();
    expect(first.session).toEqual(before);
  });

  it("applies Atordoado before exposing the power stunt consumption", () => {
    const session = sessionWithCondition("atordoado", "Atordoado");
    const before = structuredClone(session);
    const roller = vi.fn(() => 20);

    expect(() =>
      executeExtraEffortPowerStuntAttack(
        startedEncounter(),
        session,
        request,
        roller,
      ),
    ).toThrow("stunned participant cannot take any action");
    expect(roller).not.toHaveBeenCalled();
    expect(session).toEqual(before);
  });
});
