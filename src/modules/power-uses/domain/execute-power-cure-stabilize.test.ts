import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type SessionState,
} from "../../session-state";
import type { ModifierInstance, Power } from "../../powers";
import { EFFECT_SPECIFIC_EXTRAS } from "@/lib/powers/modifiers";
import {
  executePowerCureStabilize,
  type PowerCureStabilizeUseRequest,
} from "./execute-power-cure-stabilize";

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

const estabilizar: ModifierInstance = {
  id: "modifier-estabilizar-1",
  modifierId: "estabilizar",
  modifier: {
    id: "estabilizar",
    name: "Estabilizar",
    type: "extra",
    costPerRank: 1,
    appliesTo: ["cura"],
    description: "Estabiliza Moribundo automaticamente.",
  },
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

const stabilizingPower: Power = {
  id: "power-stabilize-1",
  name: "Cura Estabilizadora",
  effects: [cureEffect],
  rank: 5,
  descriptors: [],
  modifiers: [estabilizar],
};

const ordinaryPower: Power = {
  ...stabilizingPower,
  modifiers: [],
};

const objectStabilizingPower: Power = {
  ...stabilizingPower,
  id: "power-stabilize-object-1",
  modifiers: [estabilizar, affectsObjects],
};

function createStartedEncounter() {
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

function sessionWithMoribund(andDamage = false): SessionState {
  let session = applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "moribund-1",
      participantId: "hero-2",
      conditionId: "moribundo",
      label: "Moribundo",
      components: ["condition"],
      duration: { kind: "until-recovery" },
    },
  }).state;
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "actor-condition-1",
      participantId: "hero-1",
      conditionId: "alerta",
      label: "Alerta",
      components: ["condition"],
    },
  }).state;
  if (!andDamage) return session;
  return applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "dazed-1",
      participantId: "hero-2",
      conditionId: "tonto",
      label: "Tonto",
      components: ["condition"],
      duration: { kind: "turns", remaining: 1 },
    },
  }).state;
}

function sessionWithObjectMoribund(): SessionState {
  let session = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "object-1",
    kind: "object",
  }).state;
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "object-moribund-1",
      participantId: "object-1",
      conditionId: "moribundo",
      label: "Moribundo",
      components: ["condition"],
      duration: { kind: "until-recovery" },
    },
  }).state;
  return applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "actor-condition-1",
      participantId: "hero-1",
      conditionId: "alerta",
      label: "Alerta",
      components: ["condition"],
    },
  }).state;
}

function request(power: Power): PowerCureStabilizeUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetId: "hero-2",
    rule: { effectId: "cura", actionType: "standard" },
  };
}

describe("executePowerCureStabilize", () => {
  it("exposes Estabilizar in the Cure modifier catalog", () => {
    expect(EFFECT_SPECIFIC_EXTRAS).toContainEqual(
      expect.objectContaining({
        id: "estabilizar",
        appliesTo: ["cura"],
      }),
    );
  });

  it("stabilizes Moribundo automatically without rolling and preserves other conditions", () => {
    const result = executePowerCureStabilize(
      createStartedEncounter(),
      sessionWithMoribund(true),
      request(stabilizingPower),
    );

    expect(result.status).toBe("stabilized");
    expect(result.automatic).toBe(true);
    expect(result.events).toEqual([
      {
        type: "remove-condition",
        participantId: "hero-2",
        conditionInstanceId: "moribund-1",
      },
    ]);
    expect(result.session.participants["hero-2"].conditions).toMatchObject([
      { id: "dazed-1", conditionId: "tonto" },
    ]);
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
  });

  it("rejects a power without Estabilizar before changing state", () => {
    const encounter = createStartedEncounter();
    const session = sessionWithMoribund();

    expect(() =>
      executePowerCureStabilize(encounter, session, request(ordinaryPower)),
    ).toThrow("power cure stabilize requires estabilizar modifier");
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
    expect(session.participants["hero-2"].conditions).toHaveLength(1);
  });

  it("rejects a target without Moribundo before consuming the action", () => {
    const encounter = createStartedEncounter();
    const session = sessionWithMoribund();
    const withoutMoribund = applySessionEvent(session, {
      type: "remove-condition",
      participantId: "hero-2",
      conditionInstanceId: "moribund-1",
    }).state;

    expect(() =>
      executePowerCureStabilize(
        encounter,
        withoutMoribund,
        request(stabilizingPower),
      ),
    ).toThrow("power cure stabilize target must have moribundo");
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
  });

  it("requires Affects Objects before Stabilizing an object", () => {
    const encounter = createStartedEncounter();
    const session = sessionWithObjectMoribund();

    expect(() =>
      executePowerCureStabilize(encounter, session, {
        ...request(stabilizingPower),
        targetId: "object-1",
      }),
    ).toThrow("power cure stabilize requires afeta-objetos for object target");
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);

    const result = executePowerCureStabilize(encounter, session, {
      ...request(objectStabilizingPower),
      targetId: "object-1",
    });

    expect(result.status).toBe("stabilized");
    expect(result.session.participants["object-1"].conditions).toEqual([]);
  });

  it("preserves inputs and rejects an unavailable action", () => {
    const encounter = createStartedEncounter();
    const session = sessionWithMoribund();
    const before = structuredClone({ encounter, session });
    const spent = applyEncounterEvent(encounter, {
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    }).state;

    expect(() =>
      executePowerCureStabilize(spent, session, request(stabilizingPower)),
    ).toThrow("standard action has no remaining balance");
    expect({ encounter, session }).toEqual(before);
  });
});
