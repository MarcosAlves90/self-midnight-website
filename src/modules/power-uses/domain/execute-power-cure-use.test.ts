import { describe, expect, it, vi } from "vitest";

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
import { executePowerCureUse } from "./execute-power-cure-use";
import type { PowerCureUseRequest } from "./execute-power-cure";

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

const stabilizeModifier: ModifierInstance = {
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

const stabilizingPower: Power = {
  id: "power-stabilize-1",
  name: "Cura Estabilizadora",
  effects: [cureEffect],
  rank: 5,
  descriptors: [],
  modifiers: [stabilizeModifier],
};

const ordinaryPower: Power = {
  ...stabilizingPower,
  id: "power-cure-1",
  name: "Cura",
  modifiers: [],
};

function startedEncounter() {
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

function sessionWithCondition(
  conditionId: "moribundo" | "tonto",
): SessionState {
  let session = applySessionEvent(createSessionState(), {
    type: "apply-condition",
    condition: {
      id: `${conditionId}-1`,
      participantId: "hero-2",
      conditionId,
      label: conditionId === "moribundo" ? "Moribundo" : "Tonto",
      components: ["condition"],
      ...(conditionId === "moribundo"
        ? { duration: { kind: "until-recovery" as const } }
        : { duration: { kind: "turns" as const, remaining: 1 } }),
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
  return session;
}

function request(power: Power): PowerCureUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetId: "hero-2",
    rule: { effectId: "cura", actionType: "standard" },
    modifiers: [],
  };
}

describe("executePowerCureUse", () => {
  it("routes a Moribundo target with Estabilizar to the automatic operation", () => {
    const roller = vi.fn(() => {
      throw new Error("automatic stabilization must not roll");
    });

    const result = executePowerCureUse(
      startedEncounter(),
      sessionWithCondition("moribundo"),
      request(stabilizingPower),
      roller,
    );

    expect(result.kind).toBe("automatic-stabilization");
    if (result.kind !== "automatic-stabilization") {
      throw new Error("expected automatic stabilization result");
    }
    expect(result.status).toBe("stabilized");
    expect(roller).not.toHaveBeenCalled();
  });

  it("keeps ordinary Cure on the rolled path without Estabilizar", () => {
    const roller = vi.fn(() => 15);

    const result = executePowerCureUse(
      startedEncounter(),
      sessionWithCondition("moribundo"),
      request(ordinaryPower),
      roller,
    );

    expect(result.kind).toBe("rolled");
    if (result.kind !== "rolled") {
      throw new Error("expected rolled Cure result");
    }
    expect(result.resolution.outcome).toBe("success");
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("keeps a non-Moribundo target on the rolled path even with Estabilizar", () => {
    const roller = vi.fn(() => 15);

    const result = executePowerCureUse(
      startedEncounter(),
      sessionWithCondition("tonto"),
      request(stabilizingPower),
      roller,
    );

    expect(result.kind).toBe("rolled");
    if (result.kind !== "rolled") {
      throw new Error("expected rolled Cure result");
    }
    expect(result.resolution.outcome).toBe("success");
    expect(roller).toHaveBeenCalledTimes(1);
  });

  it("does not mutate dispatch inputs", () => {
    const encounter = startedEncounter();
    const session = sessionWithCondition("moribundo");
    const cureRequest = request(stabilizingPower);
    const before = structuredClone({ encounter, session, cureRequest });

    executePowerCureUse(encounter, session, cureRequest);

    expect({ encounter, session, cureRequest }).toEqual(before);
  });
});
