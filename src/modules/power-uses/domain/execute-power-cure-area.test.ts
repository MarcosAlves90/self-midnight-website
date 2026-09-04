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
  executePowerCureArea,
  type PowerCureAreaUseRequest,
} from "./execute-power-cure";

const area: ModifierInstance = {
  id: "modifier-area-1",
  modifierId: "area",
  modifier: {
    id: "area",
    name: "Área",
    type: "extra",
    costPerRank: 1,
    description: "O efeito funciona em uma área.",
  },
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

const energizante: ModifierInstance = {
  id: "modifier-energizante-1",
  modifierId: "energizante",
  modifier: {
    id: "energizante",
    name: "Energizante",
    type: "extra",
    costPerRank: 1,
    appliesTo: ["cura"],
    description: "Permite curar fadiga.",
  },
};

const empatico: ModifierInstance = {
  id: "modifier-empatico-1",
  modifierId: "empatico",
  modifier: {
    id: "empatico",
    name: "Empático",
    type: "falha",
    costPerRank: -1,
    appliesTo: ["cura"],
    description: "Transfere condições removidas ao curador.",
  },
};

const curePower: Power = {
  id: "power-cure-area-1",
  name: "Cura em Área",
  effects: [
    {
      id: "cura",
      name: "Cura",
      baseCost: 2,
      description: "Remove condições de Dano.",
      category: "geral",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: ["biológico"],
  modifiers: [area],
};

const ordinaryCurePower: Power = { ...curePower, modifiers: [] };
const energizingAreaPower: Power = {
  ...curePower,
  id: "power-cure-area-energizing-1",
  modifiers: [area, energizante],
};
const persistentAreaPower: Power = {
  ...curePower,
  id: "power-cure-area-persistent-1",
  modifiers: [area, persistent],
};
const objectAreaPower: Power = {
  ...curePower,
  id: "power-cure-area-objects-1",
  modifiers: [area, affectsObjects],
};
const empatheticAreaPower: Power = {
  ...curePower,
  id: "power-cure-area-empathetic-1",
  modifiers: [area, empatico],
};

function createStartedEncounter(): EncounterState {
  let encounter = createEncounterState("encounter-1");
  for (const participant of [
    { id: "hero-1", label: "Herói", initiative: 10 },
    { id: "hero-2", label: "Aliado", initiative: 5 },
    { id: "hero-3", label: "Aliada", initiative: 1 },
  ]) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant,
    }).state;
  }
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function applyCondition(
  state: SessionState,
  id: string,
  participantId: string,
  conditionId: string,
  label: string,
  incurable = false,
): SessionState {
  return applySessionEvent(state, {
    type: "apply-condition",
    condition: {
      id,
      participantId,
      conditionId,
      label,
      components: ["condition"],
      ...(incurable ? { incurable: true } : {}),
    },
  }).state;
}

function createDamagedSession(): SessionState {
  let session = applyCondition(
    createSessionState(),
    "actor-condition-1",
    "hero-1",
    "alerta",
    "Alerta",
  );
  session = applyCondition(
    session,
    "target-condition-1",
    "hero-2",
    "abatido",
    "Abatido",
  );
  return applyCondition(
    session,
    "target-condition-2",
    "hero-2",
    "tonto",
    "Tonto",
  );
}

function createObjectDamagedSession(): SessionState {
  let session = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "object-1",
    kind: "object",
  }).state;
  session = applyCondition(
    session,
    "object-damage-1",
    "object-1",
    "abatido",
    "Abatido",
  );
  return applyCondition(
    session,
    "actor-condition-1",
    "hero-1",
    "alerta",
    "Alerta",
  );
}

function request(
  power: Power = curePower,
  targetIds: readonly string[] = ["hero-2", "hero-3"],
): PowerCureAreaUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetIds,
    rule: { effectId: "cura", actionType: "standard" },
    modifiers: [],
  };
}

describe("executePowerCureArea", () => {
  it("rolls once, spends one action, and applies degrees independently to every target", () => {
    let session = createDamagedSession();
    session = applyCondition(
      session,
      "target-condition-3",
      "hero-3",
      "tonto",
      "Tonto",
    );
    const roller = vi.fn(() => 11);

    const result = executePowerCureArea(
      createStartedEncounter(),
      session,
      request(),
      roller,
    );

    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.resolution.degree).toBe(2);
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(result.healedByTarget).toEqual({ "hero-2": 2, "hero-3": 1 });
    expect(result.healed).toBe(3);
    expect(result.session.participants["hero-2"].conditions).toHaveLength(0);
    expect(result.session.participants["hero-3"].conditions).toHaveLength(0);
  });

  it("rejects multiple targets when the power does not have Area before rolling", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerCureArea(
        createStartedEncounter(),
        createDamagedSession(),
        request(ordinaryCurePower),
        roller,
      ),
    ).toThrow("power cure area requires area modifier");
    expect(roller).not.toHaveBeenCalled();
  });

  it.each([
    ["an empty list", []],
    ["duplicate targets", ["hero-2", "hero-2"]],
    ["a missing target", ["hero-2", "missing"]],
  ])(
    "rejects %s before rolling or consuming the action",
    (_label, targetIds) => {
      const roller = vi.fn(() => 20);
      const encounter = createStartedEncounter();

      expect(() =>
        executePowerCureArea(
          encounter,
          createDamagedSession(),
          request(curePower, targetIds),
          roller,
        ),
      ).toThrow();
      expect(roller).not.toHaveBeenCalled();
      expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
    },
  );

  it("does not change any target when the shared Cure roll fails", () => {
    let session = createDamagedSession();
    session = applyCondition(
      session,
      "target-condition-3",
      "hero-3",
      "tonto",
      "Tonto",
    );
    const before = structuredClone(session);

    const result = executePowerCureArea(
      createStartedEncounter(),
      session,
      request(),
      () => 1,
    );

    expect(result.healed).toBe(0);
    expect(result.session).toEqual(before);
    expect(result.events).toHaveLength(0);
  });

  it("requires Persistent to recover an Incurable target in Area", () => {
    const session = applyCondition(
      applyCondition(
        createSessionState(),
        "actor-condition-1",
        "hero-1",
        "alerta",
        "Alerta",
      ),
      "incurable-target-1",
      "hero-2",
      "abatido",
      "Abatido",
      true,
    );
    const encounter = createStartedEncounter();
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCureArea(
        encounter,
        session,
        request(curePower, ["hero-2"]),
        rollD20,
      ),
    ).toThrow("power cure area targets have no recoverable damage");
    expect(rollD20).not.toHaveBeenCalled();

    const result = executePowerCureArea(
      encounter,
      session,
      request(persistentAreaPower, ["hero-2"]),
      () => 20,
    );

    expect(result.healedByTarget).toEqual({ "hero-2": 1 });
    expect(result.session.participants["hero-2"].conditions).toEqual([]);
  });

  it("requires Affects Objects before Healing an object in Area", () => {
    const encounter = createStartedEncounter();
    const session = createObjectDamagedSession();
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      executePowerCureArea(
        encounter,
        session,
        request(curePower, ["object-1"]),
        rollD20,
      ),
    ).toThrow("power cure area requires afeta-objetos for object target");
    expect(rollD20).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);

    const result = executePowerCureArea(
      encounter,
      session,
      request(objectAreaPower, ["object-1"]),
      () => 20,
    );

    expect(result.healedByTarget).toEqual({ "object-1": 1 });
    expect(result.session.participants["object-1"].conditions).toEqual([]);
  });

  it("applies Energizante backlash per target without curing fatigue added during the same use", () => {
    let session = createDamagedSession();
    session = applyCondition(
      session,
      "target-condition-3",
      "hero-3",
      "fatigado",
      "Fatigado",
    );

    const result = executePowerCureArea(
      createStartedEncounter(),
      session,
      request(energizingAreaPower),
      () => 11,
    );

    expect(result.healedByTarget).toEqual({ "hero-2": 2, "hero-3": 1 });
    expect(result.session.participants["hero-3"].conditions).toHaveLength(0);
    expect(result.session.participants["hero-1"].conditions).toContainEqual(
      expect.objectContaining({
        conditionId: "fatigado",
        source: "cure:energizante",
      }),
    );
  });

  it("applies Empático backlash for conditions removed from other area targets", () => {
    const session = applyCondition(
      createDamagedSession(),
      "target-irrelevant-1",
      "hero-3",
      "alerta",
      "Alerta",
    );
    const result = executePowerCureArea(
      createStartedEncounter(),
      session,
      request(empatheticAreaPower),
      () => 11,
    );

    expect(result.healedByTarget).toEqual({ "hero-2": 2, "hero-3": 0 });
    expect(result.session.participants["hero-2"].conditions).toHaveLength(0);
    expect(result.session.participants["hero-1"].conditions).toEqual([
      expect.objectContaining({
        conditionId: "alerta",
        id: "actor-condition-1",
      }),
      expect.objectContaining({
        conditionId: "abatido",
        participantId: "hero-1",
        source: "cure:empatico",
      }),
      expect.objectContaining({
        conditionId: "tonto",
        participantId: "hero-1",
        source: "cure:empatico",
      }),
    ]);
    expect(
      result.events.filter((event) => event.type === "apply-condition"),
    ).toHaveLength(2);
  });

  it("does not apply Empático backlash for an area target equal to the actor", () => {
    let session = createDamagedSession();
    session = applyCondition(
      session,
      "actor-damage-1",
      "hero-1",
      "abatido",
      "Abatido",
    );

    const result = executePowerCureArea(
      createStartedEncounter(),
      session,
      request(empatheticAreaPower, ["hero-1", "hero-2"]),
      () => 11,
    );

    expect(result.session.participants["hero-1"].conditions).toEqual([
      expect.objectContaining({ conditionId: "alerta" }),
      expect.objectContaining({
        conditionId: "abatido",
        source: "cure:empatico",
      }),
      expect.objectContaining({
        conditionId: "tonto",
        source: "cure:empatico",
      }),
    ]);
  });
});
