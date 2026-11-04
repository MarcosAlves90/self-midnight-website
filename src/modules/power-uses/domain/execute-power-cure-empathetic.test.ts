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
import { executePowerCureUse } from "./execute-power-cure-use";

const empathetic: ModifierInstance = {
  id: "modifier-empathetic-1",
  modifierId: "empatico",
  modifier: {
    id: "empatico",
    name: "Empático",
    type: "falha",
    costPerRank: -1,
    appliesTo: ["cura"],
    description: "Você sofre as condições removidas de outra pessoa.",
  },
};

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

const stabilize: ModifierInstance = {
  id: "modifier-stabilize-1",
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

const empatheticPower: Power = {
  id: "power-cure-empathetic-1",
  name: "Cura Empática",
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
  modifiers: [empathetic],
};

const empatheticAreaPower: Power = {
  ...empatheticPower,
  id: "power-cure-empathetic-area-1",
  modifiers: [empathetic, area],
};

const empatheticStabilizePower: Power = {
  ...empatheticPower,
  id: "power-cure-empathetic-stabilize-1",
  modifiers: [empathetic, stabilize],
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
  id: string,
  participantId: string,
  conditionId: string,
  label: string,
): SessionState {
  return applySessionEvent(state, {
    type: "apply-condition",
    condition: {
      id,
      participantId,
      conditionId,
      label,
      components: ["condition"],
    },
  }).state;
}

function createSessionWithTargetConditions(
  conditions: readonly [string, string, string][] = [
    ["target-condition-1", "abatido", "Abatido"],
    ["target-condition-2", "tonto", "Tonto"],
  ],
): SessionState {
  let session = applyCondition(
    createSessionState(),
    "actor-condition-1",
    "hero-1",
    "alerta",
    "Alerta",
  );
  for (const [id, conditionId, label] of conditions) {
    session = applyCondition(session, id, "hero-2", conditionId, label);
  }
  return session;
}

function request(
  power: Power = empatheticPower,
  targetId = "hero-2",
): PowerCureUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetId,
    rule: { effectId: "cura", actionType: "standard" },
    modifiers: [],
  };
}

describe("Empático in executePowerCure", () => {
  it("reapplies every damage condition removed from another target to the actor", () => {
    const result = executePowerCure(
      createStartedEncounter(),
      createSessionWithTargetConditions(),
      request(),
      vi.fn(() => 20),
    );

    expect(result.events).toHaveLength(4);
    expect(result.session.participants["hero-2"].conditions).toHaveLength(0);
    expect(result.session.participants["hero-1"].conditions).toMatchObject([
      { conditionId: "alerta" },
      { conditionId: "abatido", source: "cure:empatico" },
      { conditionId: "tonto", source: "cure:empatico" },
    ]);
    expect(result.session.participants["hero-1"].conditions[1].id).not.toBe(
      "target-condition-1",
    );
  });

  it("copies only the conditions covered by the successful degrees", () => {
    const result = executePowerCure(
      createStartedEncounter(),
      createSessionWithTargetConditions(),
      request(),
      vi.fn(() => 5),
    );

    expect(result.resolution.degree).toBe(1);
    expect(result.healed).toBe(1);
    expect(result.session.participants["hero-2"].conditions).toMatchObject([
      { conditionId: "tonto" },
    ]);
    expect(result.session.participants["hero-1"].conditions).toMatchObject([
      { conditionId: "alerta" },
      { conditionId: "abatido", source: "cure:empatico" },
    ]);
  });

  it("does not apply backlash when Empático Cure targets the actor", () => {
    let session = applyCondition(
      createSessionState(),
      "actor-condition-1",
      "hero-1",
      "alerta",
      "Alerta",
    );
    session = applyCondition(
      session,
      "actor-condition-2",
      "hero-1",
      "tonto",
      "Tonto",
    );

    const result = executePowerCure(
      createStartedEncounter(),
      session,
      request(empatheticPower, "hero-1"),
      vi.fn(() => 20),
    );

    expect(result.session.participants["hero-1"].conditions).toMatchObject([
      { conditionId: "alerta" },
    ]);
    expect(
      result.session.participants["hero-1"].conditions.some(
        (condition) => condition.source === "cure:empatico",
      ),
    ).toBe(false);
  });

  it("does not apply backlash after a failed Cure", () => {
    const result = executePowerCure(
      createStartedEncounter(),
      createSessionWithTargetConditions([
        ["target-condition-1", "tonto", "Tonto"],
      ]),
      request(),
      vi.fn(() => 1),
    );

    expect(result.resolution.outcome).toBe("failure");
    expect(result.events).toHaveLength(0);
    expect(result.session.participants["hero-1"].conditions).toMatchObject([
      { conditionId: "alerta" },
    ]);
  });

  it("does not turn a recovered resistance penalty into an actor condition", () => {
    let session = createSessionWithTargetConditions([]);
    session = applySessionEvent(session, {
      type: "apply-temporary-modifier",
      modifier: {
        id: "resistance-penalty-1",
        participantId: "hero-2",
        label: "Resistência por Dano",
        value: -1,
        appliesTo: ["salvamento"],
        source: "damage-resistance",
      },
    }).state;

    const result = executePowerCure(
      createStartedEncounter(),
      session,
      request(),
      vi.fn(() => 20),
    );

    expect(result.healed).toBe(1);
    expect(
      result.session.participants["hero-2"].temporaryModifiers,
    ).toHaveLength(0);
    expect(result.session.participants["hero-1"].conditions).toMatchObject([
      { conditionId: "alerta" },
    ]);
  });

  it("rejects Empático with Area before rolling", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerCure(
        createStartedEncounter(),
        createSessionWithTargetConditions(),
        request(empatheticAreaPower),
        roller,
      ),
    ).toThrow("power cure empathetic combination is unsupported");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects Empático with automatic Stabilize before consuming the action", () => {
    const roller = vi.fn(() => 20);
    const session = createSessionWithTargetConditions([
      ["target-condition-1", "moribundo", "Moribundo"],
    ]);
    const encounter = createStartedEncounter();

    expect(() =>
      executePowerCureUse(
        encounter,
        session,
        request(empatheticStabilizePower),
        roller,
      ),
    ).toThrow("power cure empathetic combination is unsupported");
    expect(roller).not.toHaveBeenCalled();
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
  });
});
