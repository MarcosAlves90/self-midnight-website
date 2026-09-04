import { describe, expect, it } from "vitest";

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
  executePowerCureStabilizeArea,
  type PowerCureStabilizeAreaUseRequest,
} from "./execute-power-cure-stabilize-area";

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

const stabilizingAreaPower: Power = {
  id: "power-stabilize-area-1",
  name: "Cura Estabilizadora em Área",
  effects: [
    {
      id: "cura",
      name: "Cura",
      baseCost: 2,
      description: "Recupera condições.",
      category: "geral",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: [],
  modifiers: [area, stabilize],
};

const ordinaryAreaPower: Power = {
  ...stabilizingAreaPower,
  id: "power-area-1",
  name: "Cura em Área",
  modifiers: [area],
};

const objectStabilizingAreaPower: Power = {
  ...stabilizingAreaPower,
  id: "power-stabilize-area-object-1",
  modifiers: [area, stabilize, affectsObjects],
};

function startedEncounter(): EncounterState {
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
  session: SessionState,
  id: string,
  participantId: string,
  conditionId: string,
  label: string,
): SessionState {
  return applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id,
      participantId,
      conditionId,
      label,
      components: ["condition"],
      ...(conditionId === "moribundo"
        ? { duration: { kind: "until-recovery" as const } }
        : {}),
    },
  }).state;
}

function sessionWithMoribundTargets(): SessionState {
  let session = applyCondition(
    createSessionState(),
    "actor-alert-1",
    "hero-1",
    "alerta",
    "Alerta",
  );
  session = applyCondition(
    session,
    "target-2-moribund",
    "hero-2",
    "moribundo",
    "Moribundo",
  );
  session = applyCondition(
    session,
    "target-2-dazed",
    "hero-2",
    "tonto",
    "Tonto",
  );
  return applyCondition(
    session,
    "target-3-moribund",
    "hero-3",
    "moribundo",
    "Moribundo",
  );
}

function sessionWithObjectMoribund(): SessionState {
  let session = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "object-1",
    kind: "object",
  }).state;
  session = applyCondition(
    session,
    "object-moribund-1",
    "object-1",
    "moribundo",
    "Moribundo",
  );
  return applyCondition(session, "actor-alert-1", "hero-1", "alerta", "Alerta");
}

function request(
  power: Power = stabilizingAreaPower,
  targetIds: readonly string[] = ["hero-2", "hero-3"],
): PowerCureStabilizeAreaUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetIds,
    rule: { effectId: "cura", actionType: "standard" },
  };
}

describe("executePowerCureStabilizeArea", () => {
  it("stabilizes every Moribundo target with one action and no roll", () => {
    const result = executePowerCureStabilizeArea(
      startedEncounter(),
      sessionWithMoribundTargets(),
      request(),
    );

    expect(result.automatic).toBe(true);
    expect(result.status).toBe("stabilized");
    expect(result.stabilized).toBe(2);
    expect(result.stabilizedByTarget).toEqual({
      "hero-2": true,
      "hero-3": true,
    });
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(result.session.participants["hero-2"].conditions).toEqual([
      expect.objectContaining({ conditionId: "tonto" }),
    ]);
    expect(result.session.participants["hero-3"].conditions).toEqual([]);
    expect(result.events).toEqual([
      {
        type: "remove-condition",
        participantId: "hero-2",
        conditionInstanceId: "target-2-moribund",
      },
      {
        type: "remove-condition",
        participantId: "hero-3",
        conditionInstanceId: "target-3-moribund",
      },
    ]);
  });

  it("does not change non-Moribundo targets when they share the area", () => {
    const session = applyCondition(
      sessionWithMoribundTargets(),
      "target-4-alert",
      "hero-3",
      "alerta",
      "Alerta",
    );
    const result = executePowerCureStabilizeArea(
      startedEncounter(),
      session,
      request(stabilizingAreaPower, ["hero-2", "hero-3"]),
    );

    expect(result.stabilizedByTarget).toEqual({
      "hero-2": true,
      "hero-3": true,
    });
    expect(result.session.participants["hero-3"].conditions).toEqual([
      expect.objectContaining({ conditionId: "alerta" }),
    ]);
  });

  it("requires Affects Objects before Stabilizing an object in Area", () => {
    const encounter = startedEncounter();
    const session = sessionWithObjectMoribund();

    expect(() =>
      executePowerCureStabilizeArea(
        encounter,
        session,
        request(stabilizingAreaPower, ["object-1"]),
      ),
    ).toThrow(
      "power cure stabilize area requires afeta-objetos for object target",
    );
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);

    const result = executePowerCureStabilizeArea(
      encounter,
      session,
      request(objectStabilizingAreaPower, ["object-1"]),
    );

    expect(result.stabilizedByTarget).toEqual({ "object-1": true });
    expect(result.session.participants["object-1"].conditions).toEqual([]);
  });

  it.each([
    ["without Area", { ...stabilizingAreaPower, modifiers: [stabilize] }],
    ["without Stabilize", ordinaryAreaPower],
  ])("rejects a power %s before consuming the action", (_label, power) => {
    const encounter = startedEncounter();
    expect(() =>
      executePowerCureStabilizeArea(
        encounter,
        sessionWithMoribundTargets(),
        request(power),
      ),
    ).toThrow();
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
  });

  it("rejects duplicate, missing, and ineffective target lists before acting", () => {
    const encounter = startedEncounter();
    const session = sessionWithMoribundTargets();

    for (const targetIds of [
      ["hero-2", "hero-2"],
      ["hero-2", "missing"],
      ["hero-1"],
    ]) {
      expect(() =>
        executePowerCureStabilizeArea(
          encounter,
          session,
          request(stabilizingAreaPower, targetIds),
        ),
      ).toThrow();
    }
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
  });

  it("does not partially consume the action when it is unavailable", () => {
    const encounter = startedEncounter();
    const session = sessionWithMoribundTargets();
    const spent = applyEncounterEvent(encounter, {
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    }).state;

    expect(() =>
      executePowerCureStabilizeArea(spent, session, request()),
    ).toThrow("standard action has no remaining balance");
    expect(session.participants["hero-2"].conditions).toHaveLength(2);
  });
});
