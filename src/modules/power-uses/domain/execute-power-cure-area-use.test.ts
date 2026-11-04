import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import { applySessionEvent, createSessionState } from "../../session-state";
import type { ModifierInstance, Power } from "../../powers";
import { executePowerCureAreaUse } from "./execute-power-cure-area-use";
import type { PowerCureAreaUseRequest } from "./execute-power-cure";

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

const areaPower: Power = {
  id: "power-area-dispatch-1",
  name: "Cura em Área",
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
  modifiers: [area],
};

const stabilizingAreaPower: Power = {
  ...areaPower,
  id: "power-stabilize-area-dispatch-1",
  modifiers: [area, stabilize],
};

function encounter() {
  let state = createEncounterState("encounter-1");
  for (const participant of [
    { id: "hero-1", label: "Herói", initiative: 10 },
    { id: "hero-2", label: "Aliado", initiative: 5 },
  ]) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant,
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function request(
  power: Power,
  targetIds = ["hero-2"],
): PowerCureAreaUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetIds,
    rule: { effectId: "cura", actionType: "standard" },
    modifiers: [],
  };
}

function sessionWith(conditionId: "moribundo" | "abatido") {
  let session = applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: "actor-alert-1",
      participantId: "hero-1",
      conditionId: "alerta",
      label: "Alerta",
      components: ["condition"],
    },
  }).state;
  return applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: `${conditionId}-1`,
      participantId: "hero-2",
      conditionId,
      label: conditionId === "moribundo" ? "Moribundo" : "Abatido",
      components: ["condition"],
      ...(conditionId === "moribundo"
        ? { duration: { kind: "until-recovery" as const } }
        : {}),
    },
  }).state;
}

describe("executePowerCureAreaUse", () => {
  it("routes Area plus Stabilize to the automatic operation", () => {
    const roller = vi.fn(() => {
      throw new Error("automatic stabilization must not roll");
    });

    const result = executePowerCureAreaUse(
      encounter(),
      sessionWith("moribundo"),
      request(stabilizingAreaPower),
      roller,
    );

    expect(result.kind).toBe("automatic-area-stabilization");
    expect(roller).not.toHaveBeenCalled();
  });

  it("keeps ordinary Area Cure on the rolled path", () => {
    const roller = vi.fn(() => 15);

    const result = executePowerCureAreaUse(
      encounter(),
      sessionWith("abatido"),
      request(areaPower),
      roller,
    );

    expect(result.kind).toBe("rolled-area");
    expect(roller).toHaveBeenCalledTimes(1);
  });
});
