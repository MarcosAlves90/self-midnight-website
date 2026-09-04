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
  executePowerCureAtPerception,
  type PowerCureAtPerceptionUseRequest,
} from "./execute-power-cure";

const perceptionExtra: ModifierInstance = {
  id: "modifier-perception-1",
  modifierId: "percepcao-extra",
  modifier: {
    id: "percepcao-extra",
    name: "Percepção",
    type: "extra",
    costPerRank: 1,
    appliesTo: ["cura"],
    description: "Remove o ataque de toque da Cura à Distância.",
  },
};

const perceptionCurePower: Power = {
  id: "power-cure-perception-1",
  name: "Cura Perceptiva",
  effects: [
    {
      id: "cura",
      name: "Cura",
      baseCost: 3,
      description: "Cura um alvo percebido.",
      category: "geral",
      action: "padrao",
      range: "distancia",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: ["biológico"],
  modifiers: [perceptionExtra],
};

const closeCurePower: Power = {
  ...perceptionCurePower,
  id: "power-cure-close-1",
  effects: [{ ...perceptionCurePower.effects[0], range: "perto" }],
  modifiers: [],
};

const rangedCureWithoutPerceptionExtra: Power = {
  ...perceptionCurePower,
  id: "power-cure-ranged-without-perception-1",
  modifiers: [],
};

const objectPerceptionCurePower: Power = {
  ...perceptionCurePower,
  id: "power-cure-perception-objects-1",
  modifiers: [
    perceptionExtra,
    {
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
    } satisfies ModifierInstance,
  ],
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

function createDamagedSession(): SessionState {
  let session = createSessionState();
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
  return applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "target-condition-1",
      participantId: "hero-2",
      conditionId: "tonto",
      label: "Tonto",
      components: ["condition"],
      duration: { kind: "turns", remaining: 1 },
    },
  }).state;
}

function createObjectDamagedSession(): SessionState {
  let session = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "object-1",
    kind: "object",
  }).state;
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "object-damage-1",
      participantId: "object-1",
      conditionId: "tonto",
      label: "Tonto",
      components: ["condition"],
      duration: { kind: "turns", remaining: 1 },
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

function request(
  power: Power = perceptionCurePower,
): PowerCureAtPerceptionUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetId: "hero-2",
    rule: { effectId: "cura", actionType: "standard" },
    modifiers: [],
    perception: { kind: "perception", targetPerceived: true },
  };
}

describe("executePowerCureAtPerception", () => {
  it("resolves Cure for an explicitly perceived target with one roll and one action", () => {
    const roller = vi.fn(() => 20);

    const result = executePowerCureAtPerception(
      createStartedEncounter(),
      createDamagedSession(),
      request(),
      roller,
    );

    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.perception).toEqual({
      kind: "perception",
      targetPerceived: true,
    });
    expect(result.healed).toBe(1);
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(result.session.participants["hero-2"].conditions).toHaveLength(0);
  });

  it("rejects a non-ranged profile before consulting the roller", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerCureAtPerception(
        createStartedEncounter(),
        createDamagedSession(),
        request(closeCurePower),
        roller,
      ),
    ).toThrow("power cure at perception requires distance range");
    expect(roller).not.toHaveBeenCalled();
  });

  it("requires the Perception extra on a ranged Cure before consulting the roller", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerCureAtPerception(
        createStartedEncounter(),
        createDamagedSession(),
        request(rangedCureWithoutPerceptionExtra),
        roller,
      ),
    ).toThrow("power cure at perception requires perception modifier");
    expect(roller).not.toHaveBeenCalled();
  });

  it("requires Affects Objects before Healing an object by Perception", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerCureAtPerception(
        createStartedEncounter(),
        createObjectDamagedSession(),
        { ...request(), targetId: "object-1" },
        roller,
      ),
    ).toThrow("power cure requires afeta-objetos for object target");
    expect(roller).not.toHaveBeenCalled();

    const result = executePowerCureAtPerception(
      createStartedEncounter(),
      createObjectDamagedSession(),
      { ...request(objectPerceptionCurePower), targetId: "object-1" },
      () => 20,
    );

    expect(result.healed).toBe(1);
    expect(result.session.participants["object-1"].conditions).toEqual([]);
  });

  it("rejects an unperceived target before consulting the roller", () => {
    const roller = vi.fn(() => 20);
    const unperceivedRequest = {
      ...request(),
      perception: { kind: "perception", targetPerceived: false },
    } as unknown as PowerCureAtPerceptionUseRequest;

    expect(() =>
      executePowerCureAtPerception(
        createStartedEncounter(),
        createDamagedSession(),
        unperceivedRequest,
        roller,
      ),
    ).toThrow("power cure perception target must be perceived");
    expect(roller).not.toHaveBeenCalled();
  });

  it("enforces one Cure per turn before a second roller", () => {
    const encounter = createStartedEncounter();
    const session = createDamagedSession();
    const roller = vi.fn(() => 20);

    const first = executePowerCureAtPerception(
      encounter,
      session,
      request(),
      roller,
    );

    expect(() =>
      executePowerCureAtPerception(first.encounter, session, request(), roller),
    ).toThrow("power cure can only be used once per turn");
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("does not mutate encounter, session or request inputs", () => {
    const encounter = createStartedEncounter();
    const session = createDamagedSession();
    const cureRequest = request();
    const originalEncounter = structuredClone(encounter);
    const originalSession = structuredClone(session);
    const originalRequest = structuredClone(cureRequest);

    executePowerCureAtPerception(encounter, session, cureRequest, () => 20);

    expect(encounter).toEqual(originalEncounter);
    expect(session).toEqual(originalSession);
    expect(cureRequest).toEqual(originalRequest);
  });
});
