import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
  type EncounterState,
} from "../../encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type SessionState,
} from "../../session-state";
import type { Power } from "../../powers";
import {
  executePowerCure,
  type PowerCureUseRequest,
} from "./execute-power-cure";

const cureEffect = {
  id: "cura",
  name: "Cura",
  baseCost: 2,
  description: "Remove condições de Dano.",
  category: "geral" as const,
  action: "padrao" as const,
  range: "perto" as const,
  duration: "instantaneo" as const,
};

const damageEffect = {
  id: "dano",
  name: "Dano",
  baseCost: 1,
  description: "Causa Dano.",
  category: "ataque" as const,
  action: "padrao" as const,
  range: "perto" as const,
  duration: "instantaneo" as const,
};

const curePower: Power = {
  id: "power-cure-1",
  name: "Cura Revigorante",
  effects: [cureEffect],
  rank: 5,
  descriptors: ["biológico"],
  modifiers: [],
};

const powerWithDamage: Power = {
  ...curePower,
  effects: [cureEffect, damageEffect],
};

const request: PowerCureUseRequest = {
  power: curePower,
  actorId: "hero-1",
  targetId: "hero-2",
  rule: { effectId: "cura", actionType: "standard" },
  modifiers: [],
};

function createStartedEncounter(): EncounterState {
  let encounter = createEncounterState("encounter-1");
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "hero-2", label: "Aliado", initiative: 5 },
  }).state;
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function applyCondition(
  state: SessionState,
  condition: {
    id: string;
    participantId: string;
    conditionId: string;
    label: string;
    duration?:
      | { kind: "until-recovery" }
      | { kind: "turns"; remaining: number };
  },
): SessionState {
  return applySessionEvent(state, {
    type: "apply-condition",
    condition: { ...condition, components: ["condition"] },
  }).state;
}

function sessionWithMoribund(): SessionState {
  let session = createSessionState();
  session = applyCondition(session, {
    id: "moribund-1",
    participantId: "hero-2",
    conditionId: "moribundo",
    label: "Moribundo",
    duration: { kind: "until-recovery" },
  });
  return applyCondition(session, {
    id: "actor-condition-1",
    participantId: "hero-1",
    conditionId: "alerta",
    label: "Alerta",
  });
}

function sessionWithDamageAndPenalty(): SessionState {
  let session = sessionWithMoribund();
  session = applySessionEvent(session, {
    type: "remove-condition",
    participantId: "hero-2",
    conditionInstanceId: "moribund-1",
  }).state;
  session = applyCondition(session, {
    id: "incapacitated-1",
    participantId: "hero-2",
    conditionId: "incapacitado",
    label: "Incapacitado",
    duration: { kind: "until-recovery" },
  });
  session = applyCondition(session, {
    id: "staggered-1",
    participantId: "hero-2",
    conditionId: "abatido",
    label: "Abatido",
    duration: { kind: "until-recovery" },
  });
  session = applySessionEvent(session, {
    type: "apply-temporary-modifier",
    modifier: {
      id: "penalty-1",
      participantId: "hero-2",
      label: "Dano: penalidade de Resistência",
      value: -1,
      appliesTo: ["salvamento"],
      source: "damage-resistance",
      duration: { kind: "until-recovery" },
    },
  }).state;
  session = applySessionEvent(session, {
    type: "apply-temporary-modifier",
    modifier: {
      id: "penalty-2",
      participantId: "hero-2",
      label: "Dano: penalidade de Resistência",
      value: -1,
      appliesTo: ["salvamento"],
      source: "damage-resistance",
      duration: { kind: "until-recovery" },
    },
  }).state;
  return session;
}

function selfCureSession(): SessionState {
  return applyCondition(createSessionState(), {
    id: "self-dazed-1",
    participantId: "hero-1",
    conditionId: "tonto",
    label: "Tonto",
    duration: { kind: "turns", remaining: 1 },
  });
}

describe("executePowerCure", () => {
  it("uses the effective Cure rank and removes Moribundo on the first success", () => {
    const result = executePowerCure(
      createStartedEncounter(),
      sessionWithMoribund(),
      request,
      () => 5,
    );

    expect(result.resolution.modifierTotal).toBe(5);
    expect(result.resolution.request.target).toEqual({
      label: "CD de Cura",
      value: 10,
      kind: "cd",
    });
    expect(result.healed).toBe(1);
    expect(result.events).toEqual([
      {
        type: "remove-condition",
        participantId: "hero-2",
        conditionInstanceId: "moribund-1",
      },
    ]);
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(result.session.participants["hero-2"].conditions).toEqual([]);
  });

  it("removes worse damage conditions before damage-resistance penalties", () => {
    const result = executePowerCure(
      createStartedEncounter(),
      sessionWithDamageAndPenalty(),
      request,
      () => 15,
    );

    expect(result.resolution.degree).toBe(3);
    expect(result.healed).toBe(3);
    expect(result.session.participants["hero-2"].conditions).toEqual([]);
    expect(
      result.session.participants["hero-2"].temporaryModifiers,
    ).toHaveLength(1);
    expect(result.session.participants["hero-2"].temporaryModifiers[0].id).toBe(
      "penalty-2",
    );
  });

  it("consumes the action but leaves session unchanged after a failed Cure check", () => {
    const encounter = createStartedEncounter();
    const session = sessionWithMoribund();

    const result = executePowerCure(encounter, session, request, () => 1);

    expect(result.healed).toBe(0);
    expect(result.events).toEqual([]);
    expect(result.session).toEqual(session);
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
  });

  it("allows self-Cure when the actor can spend the action", () => {
    const result = executePowerCure(
      createStartedEncounter(),
      selfCureSession(),
      { ...request, targetId: "hero-1" },
      () => 5,
    );

    expect(result.healed).toBe(1);
  });

  it("rejects a non-Cure effect before rolling", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCure(
        createStartedEncounter(),
        sessionWithMoribund(),
        {
          ...request,
          power: powerWithDamage,
          rule: { ...request.rule, effectId: "dano" },
        },
        rollD20,
      ),
    ).toThrow("power cure must use cura effect");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("does not mutate power, encounter, session, or request", () => {
    const encounter = createStartedEncounter();
    const session = sessionWithMoribund();
    const before = structuredClone({ encounter, session, request });

    executePowerCure(encounter, session, request, () => 5);

    expect({ encounter, session, request }).toEqual(before);
  });
});
