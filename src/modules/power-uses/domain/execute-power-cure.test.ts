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
import type { ModifierInstance, Power } from "../../powers";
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

const energizante: ModifierInstance = {
  id: "modifier-energizante-1",
  modifierId: "energizante",
  modifier: {
    id: "energizante",
    name: "Energizante",
    type: "extra",
    costPerRank: 1,
    appliesTo: ["cura"],
    description: "Permite curar Fatigado e Exausto.",
  },
};

const energizingCurePower: Power = {
  ...curePower,
  modifiers: [energizante],
};

const persistent: ModifierInstance = {
  id: "modifier-persistent-1",
  modifierId: "persistente",
  modifier: {
    id: "persistente",
    name: "Persistente",
    type: "extra",
    costPerRank: 1,
    isFlat: true,
    appliesTo: ["cura"],
    description: "Permite remover efeitos Incuráveis.",
  },
};

const persistentCurePower: Power = {
  ...curePower,
  modifiers: [persistent],
};

const affectsObjects: ModifierInstance = {
  id: "modifier-affects-objects-1",
  modifierId: "afeta-objetos",
  modifier: {
    id: "afeta-objetos",
    name: "Afeta Objetos",
    type: "extra",
    costPerRank: 1,
    appliesTo: ["cura"],
    description: "Permite tratar dano em objetos.",
  },
};

const objectCurePower: Power = {
  ...curePower,
  modifiers: [affectsObjects],
};

const objectOnlyCurePower: Power = {
  ...curePower,
  modifiers: [
    {
      id: "modifier-affects-only-objects-1",
      modifierId: "afeta-apenas-objetos",
      modifier: {
        id: "afeta-apenas-objetos",
        name: "Afeta Apenas Objetos",
        type: "extra",
        costPerRank: 0,
        appliesTo: ["cura"],
        description: "Permite curar somente objetos.",
      },
    } satisfies ModifierInstance,
  ],
};

const ressurreicao: ModifierInstance = {
  id: "modifier-ressurreicao-1",
  modifierId: "ressurreicao",
  modifier: {
    id: "ressurreicao",
    name: "Ressurreição",
    type: "extra",
    costPerRank: 1,
    appliesTo: ["cura"],
    description: "Permite restaurar a vida dos mortos.",
  },
};

const resurrectionCurePower: Power = {
  ...curePower,
  modifiers: [ressurreicao],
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
      | { kind: "turns"; remaining: number }
      | { kind: "permanent" };
    incurable?: boolean;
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

function sessionWithFatigue(
  conditionId: "fatigado" | "exausto",
  targetId = "hero-2",
): SessionState {
  let session = applyCondition(createSessionState(), {
    id: "actor-condition-1",
    participantId: "hero-1",
    conditionId: "alerta",
    label: "Alerta",
  });
  return applyCondition(session, {
    id: `${conditionId}-1`,
    participantId: targetId,
    conditionId,
    label: conditionId === "fatigado" ? "Fatigado" : "Exausto",
    duration: { kind: "until-recovery" },
  });
}

function sessionWithDead(): SessionState {
  let session = applyCondition(createSessionState(), {
    id: "actor-condition-1",
    participantId: "hero-1",
    conditionId: "alerta",
    label: "Alerta",
  });
  return applyCondition(session, {
    id: "dead-1",
    participantId: "hero-2",
    conditionId: "morto",
    label: "Morto",
    duration: { kind: "permanent" },
  });
}

function sessionWithIncurableDead(): SessionState {
  let session = applyCondition(createSessionState(), {
    id: "actor-condition-1",
    participantId: "hero-1",
    conditionId: "alerta",
    label: "Alerta",
  });
  return applyCondition(session, {
    id: "dead-1",
    participantId: "hero-2",
    conditionId: "morto",
    label: "Morto",
    incurable: true,
    duration: { kind: "permanent" },
  });
}

function sessionWithObjectDamage(): SessionState {
  let session = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "object-1",
    kind: "object",
  }).state;
  session = applyCondition(session, {
    id: "object-damage-1",
    participantId: "object-1",
    conditionId: "abatido",
    label: "Abatido",
    duration: { kind: "until-recovery" },
  });
  return applyCondition(session, {
    id: "actor-condition-1",
    participantId: "hero-1",
    conditionId: "alerta",
    label: "Alerta",
  });
}

describe("executePowerCure", () => {
  it("rejects a dead target without the Ressurreição extra", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCure(
        createStartedEncounter(),
        sessionWithDead(),
        request,
        rollD20,
      ),
    ).toThrow("power cure requires ressurreicao to restore morto");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("requires an explicit and valid time-since-death window", () => {
    const rollD20 = vi.fn(() => 20);
    const resurrectionRequest = {
      ...request,
      power: resurrectionCurePower,
    };

    expect(() =>
      executePowerCure(
        createStartedEncounter(),
        sessionWithDead(),
        resurrectionRequest,
        rollD20,
      ),
    ).toThrow("resurrection minutes since death are required");
    expect(rollD20).not.toHaveBeenCalled();

    expect(() =>
      executePowerCure(
        createStartedEncounter(),
        sessionWithDead(),
        { ...resurrectionRequest, minutesSinceDeath: 5 },
        rollD20,
      ),
    ).toThrow("resurrection target is outside rank window");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("restores a dead target as Incapacitado with a successful CD 20 check", () => {
    const result = executePowerCure(
      createStartedEncounter(),
      sessionWithDead(),
      {
        ...request,
        power: resurrectionCurePower,
        minutesSinceDeath: 4,
      },
      () => 15,
    );

    expect(result.resolution.request.target).toEqual({
      label: "CD de Ressurreição",
      value: 20,
      kind: "cd",
    });
    expect(result.resurrection).toEqual({
      status: "restored",
      minutesSinceDeath: 4,
      retryRequiresExtraEffort: false,
    });
    expect(result.healed).toBe(1);
    expect(result.events).toHaveLength(2);
    expect(result.session.participants["hero-2"].conditions).toMatchObject([
      {
        id: "dead-1",
        conditionId: "incapacitado",
        label: "Incapacitado",
        duration: { kind: "until-recovery" },
      },
    ]);
  });

  it("requires Persistent to restore an Incurable dead target", () => {
    const resurrectionRequest = {
      ...request,
      power: resurrectionCurePower,
      minutesSinceDeath: 4,
    };
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCure(
        createStartedEncounter(),
        sessionWithIncurableDead(),
        resurrectionRequest,
        rollD20,
      ),
    ).toThrow("power cure requires persistente for incurable damage");
    expect(rollD20).not.toHaveBeenCalled();

    const result = executePowerCure(
      createStartedEncounter(),
      sessionWithIncurableDead(),
      {
        ...resurrectionRequest,
        power: {
          ...resurrectionCurePower,
          modifiers: [ressurreicao, persistent],
        },
      },
      () => 15,
    );

    expect(result.resurrection?.status).toBe("restored");
    expect(result.session.participants["hero-2"].conditions).toMatchObject([
      expect.objectContaining({ conditionId: "incapacitado", incurable: true }),
    ]);
  });

  it("requires Affects Objects before Healing an object", () => {
    const encounter = createStartedEncounter();
    const session = sessionWithObjectDamage();
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCure(
        encounter,
        session,
        { ...request, targetId: "object-1" },
        rollD20,
      ),
    ).toThrow("power cure requires afeta-objetos for object target");
    expect(rollD20).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
  });

  it("heals an object with Affects Objects using the regular damage ledger", () => {
    const result = executePowerCure(
      createStartedEncounter(),
      sessionWithObjectDamage(),
      { ...request, power: objectCurePower, targetId: "object-1" },
      () => 20,
    );

    expect(result.healed).toBe(1);
    expect(result.session.participants["object-1"].kind).toBe("object");
    expect(result.session.participants["object-1"].conditions).toEqual([]);
  });

  it("heals an object with Affects Only Objects", () => {
    const result = executePowerCure(
      createStartedEncounter(),
      sessionWithObjectDamage(),
      { ...request, power: objectOnlyCurePower, targetId: "object-1" },
      () => 20,
    );

    expect(result.healed).toBe(1);
  });

  it("rejects Affects Only Objects against a character before rolling", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCure(
        createStartedEncounter(),
        sessionWithFatigue("fatigado"),
        { ...request, power: objectOnlyCurePower },
        rollD20,
      ),
    ).toThrow("power cure affects only objects");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("consumes the action but leaves the dead target unchanged after a failed resurrection", () => {
    const session = sessionWithDead();
    const result = executePowerCure(
      createStartedEncounter(),
      session,
      {
        ...request,
        power: resurrectionCurePower,
        minutesSinceDeath: 4,
      },
      () => 10,
    );

    expect(result.resurrection).toEqual({
      status: "failed",
      minutesSinceDeath: 4,
      retryRequiresExtraEffort: true,
    });
    expect(result.healed).toBe(0);
    expect(result.events).toEqual([]);
    expect(result.session).toEqual(session);
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
  });

  it("rejects fatigue recovery when Energizante is not selected", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCure(
        createStartedEncounter(),
        sessionWithFatigue("fatigado"),
        request,
        rollD20,
      ),
    ).toThrow("power cure target has no recoverable damage");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("recovers Fatigado with one degree and transfers the condition to another actor", () => {
    const result = executePowerCure(
      createStartedEncounter(),
      sessionWithFatigue("fatigado"),
      {
        ...request,
        power: energizingCurePower,
      },
      () => 5,
    );

    expect(result.resolution.degree).toBe(1);
    expect(result.healed).toBe(1);
    expect(result.events).toHaveLength(2);
    expect(result.session.participants["hero-2"].conditions).toEqual([]);
    expect(result.session.participants["hero-1"].conditions).toMatchObject([
      { conditionId: "alerta" },
      { conditionId: "fatigado", source: "cure:energizante" },
    ]);
  });

  it("recovers Exausto only with two degrees", () => {
    const result = executePowerCure(
      createStartedEncounter(),
      sessionWithFatigue("exausto"),
      {
        ...request,
        power: energizingCurePower,
      },
      () => 10,
    );

    expect(result.resolution.degree).toBe(2);
    expect(result.healed).toBe(1);
    expect(result.session.participants["hero-2"].conditions).toEqual([]);
    expect(result.session.participants["hero-1"].conditions).toMatchObject([
      { conditionId: "alerta" },
      { conditionId: "exausto", source: "cure:energizante" },
    ]);
  });

  it("recovers damage before fatigue when both are available", () => {
    const result = executePowerCure(
      createStartedEncounter(),
      {
        ...sessionWithDamageAndPenalty(),
        participants: {
          ...sessionWithDamageAndPenalty().participants,
          "hero-2": {
            ...sessionWithDamageAndPenalty().participants["hero-2"],
            conditions: [
              ...sessionWithDamageAndPenalty().participants["hero-2"]
                .conditions,
              {
                id: "fatigued-1",
                participantId: "hero-2",
                conditionId: "fatigado",
                label: "Fatigado",
                components: ["condition"],
              },
            ],
          },
        },
      },
      {
        ...request,
        power: energizingCurePower,
      },
      () => 15,
    );

    expect(result.healed).toBe(3);
    expect(result.session.participants["hero-2"].conditions).toMatchObject([
      { conditionId: "fatigado" },
    ]);
    expect(
      result.session.participants["hero-2"].temporaryModifiers,
    ).toHaveLength(1);
    expect(result.session.participants["hero-1"].conditions).toMatchObject([
      { conditionId: "alerta" },
    ]);
  });

  it("consumes the action but leaves fatigue and backlash unchanged after a failed check", () => {
    const session = sessionWithFatigue("fatigado");
    const result = executePowerCure(
      createStartedEncounter(),
      session,
      { ...request, power: energizingCurePower },
      () => 1,
    );

    expect(result.healed).toBe(0);
    expect(result.events).toEqual([]);
    expect(result.session).toEqual(session);
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
  });

  it("does not use Energizante to remove the actor's own fatigue", () => {
    const session = sessionWithFatigue("fatigado", "hero-1");
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCure(
        createStartedEncounter(),
        session,
        {
          ...request,
          actorId: "hero-1",
          targetId: "hero-1",
          power: energizingCurePower,
        },
        rollD20,
      ),
    ).toThrow("power cure target has no recoverable damage");
    expect(rollD20).not.toHaveBeenCalled();
  });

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
    expect(result.resurrection).toBeNull();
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

  it("does not recover an Incurable damage condition without Persistent", () => {
    const rollD20 = vi.fn(() => 20);
    let session = applyCondition(createSessionState(), {
      id: "incurable-dazed-1",
      participantId: "hero-2",
      conditionId: "tonto",
      label: "Tonto",
      incurable: true,
    });
    session = applyCondition(session, {
      id: "actor-condition-1",
      participantId: "hero-1",
      conditionId: "alerta",
      label: "Alerta",
    });
    const encounter = createStartedEncounter();

    expect(() =>
      executePowerCure(encounter, session, request, rollD20),
    ).toThrow("power cure target has no recoverable damage");
    expect(rollD20).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
  });

  it("recovers an Incurable damage condition with Persistent", () => {
    let session = applyCondition(createSessionState(), {
      id: "incurable-dazed-1",
      participantId: "hero-2",
      conditionId: "tonto",
      label: "Tonto",
      incurable: true,
    });
    session = applyCondition(session, {
      id: "actor-condition-1",
      participantId: "hero-1",
      conditionId: "alerta",
      label: "Alerta",
    });

    const result = executePowerCure(
      createStartedEncounter(),
      session,
      { ...request, power: persistentCurePower },
      () => 20,
    );

    expect(result.healed).toBe(1);
    expect(result.session.participants["hero-2"].conditions).toEqual([]);
  });
});
