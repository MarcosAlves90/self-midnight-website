import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import { applySessionEvent, createSessionState } from "../../session-state";
import type { SessionState } from "../../session-state";
import type { Effect, Power } from "../../powers";
import { executeExtraEffortPowerStuntSavingThrow } from "./execute-extra-effort-power-stunt-saving-throw";
import type { ExtraEffortPowerStuntSavingThrowRequest } from "./types";

const alternativeEffect: Effect = {
  id: "affliction-1",
  name: "Aflição",
  baseCost: 2,
  description: "Contém o alvo.",
  category: "controle",
  action: "padrao",
  range: "perto",
  duration: "sustentado",
};

const alternative: Power = {
  id: "power-1-alt",
  name: "Prisão de Energia",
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
      id: "damage-1",
      name: "Dano",
      baseCost: 2,
      description: "Energia concentrada.",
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

const request: ExtraEffortPowerStuntSavingThrowRequest = {
  participantId: "hero-1",
  turnKey: "round-1:hero-1",
  alternativePowerId: "power-1-alt",
  alternativeEffectId: "affliction-1",
  use: {
    power,
    actorId: "hero-1",
    targetId: "villain-1",
    rule: {
      effectId: "affliction-1",
      actionType: "standard",
      save: "fortitude",
    },
    modifiers: [{ label: "Poder", value: 2 }],
  },
};

describe("executeExtraEffortPowerStuntSavingThrow", () => {
  it("executes the declared alternative through the saving throw engine", () => {
    const session = sessionWithHero();
    const beforePower = structuredClone(power);
    const beforeRequest = structuredClone(request);

    const result = executeExtraEffortPowerStuntSavingThrow(
      startedEncounter(),
      session,
      request,
      () => 10,
    );

    expect(result.power.alternativePowerId).toBe("power-1-alt");
    expect(result.power.alternative.id).toBe("power-1-alt");
    expect(result.use.powerId).toBe("power-1-alt");
    expect(result.use.effectId).toBe("affliction-1");
    expect(result.use.execution.request.savingThrow.difficulty).toEqual({
      label: "CD",
      value: 20,
      kind: "cd",
    });
    expect(result.use.execution.encounter.actionsByParticipant["hero-1"].standard).toBe(
      0,
    );
    expect(result.session.participants["hero-1"].extraEffort.pendingFatigue).toBe(
      1,
    );
    expect(power).toEqual(beforePower);
    expect(request).toEqual(beforeRequest);
  });

  it("rejects an actor mismatch before consuming effort or rolling", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);
    const roller = vi.fn(() => 10);

    expect(() =>
      executeExtraEffortPowerStuntSavingThrow(
        startedEncounter(),
        session,
        { ...request, participantId: "hero-2" },
        roller,
      ),
    ).toThrow("extra-effort power stunt saving throw participant must match actor");
    expect(roller).not.toHaveBeenCalled();
    expect(session).toEqual(before);
  });

  it("rejects an effect mismatch before consuming effort", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortPowerStuntSavingThrow(
        startedEncounter(),
        session,
        {
          ...request,
          use: {
            ...request.use,
            rule: { ...request.use.rule, effectId: "damage-1" },
          },
        },
      ),
    ).toThrow("extra-effort power stunt effect must match saving throw effect");
    expect(session).toEqual(before);
  });

  it("rejects a repeated stunt before rolling", () => {
    const first = executeExtraEffortPowerStuntSavingThrow(
      startedEncounter(),
      sessionWithHero(),
      request,
      () => 10,
    );
    const roller = vi.fn(() => 20);
    const before = structuredClone(first.session);

    expect(() =>
      executeExtraEffortPowerStuntSavingThrow(
        first.encounter,
        first.session,
        request,
        roller,
      ),
    ).toThrow("extra effort already used this turn");
    expect(roller).not.toHaveBeenCalled();
    expect(first.session).toEqual(before);
  });
});
