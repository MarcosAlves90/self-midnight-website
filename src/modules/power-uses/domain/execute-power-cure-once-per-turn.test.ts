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
import {
  executePowerCure,
  type PowerCureUseRequest,
} from "./execute-power-cure";
import { executePowerCureStabilize } from "./execute-power-cure-stabilize";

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

const curePower: Power = {
  id: "power-cure-1",
  name: "Cura",
  effects: [cureEffect],
  rank: 5,
  descriptors: [],
  modifiers: [],
};

const stabilizingPower: Power = {
  ...curePower,
  id: "power-stabilize-1",
  name: "Cura Estabilizadora",
  modifiers: [stabilizeModifier],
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

function sessionWithConditions(
  conditionIds: readonly ("moribundo" | "abatido" | "tonto")[],
): SessionState {
  let session = createSessionState();
  for (const [index, conditionId] of conditionIds.entries()) {
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: `${conditionId}-${index + 1}`,
        participantId: "hero-2",
        conditionId,
        label: conditionId,
        components: ["condition"],
      },
    }).state;
  }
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
  power: Power,
  actionType: "standard" | "move" | "free" = "standard",
): PowerCureUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetId: "hero-2",
    rule: { effectId: "cura", actionType },
    modifiers: [],
  };
}

describe("Cure once-per-turn invariant", () => {
  it("records a Cure use and rejects a duplicate encounter event in the same turn", () => {
    const encounter = startedEncounter();
    const first = applyEncounterEvent(encounter, {
      type: "record-cure-use",
      participantId: "hero-1",
      turnKey: "1:hero-1",
    });

    expect(first.state.cureUseTurnByParticipant?.["hero-1"]).toBe("1:hero-1");
    expect(() =>
      applyEncounterEvent(first.state, {
        type: "record-cure-use",
        participantId: "hero-1",
        turnKey: "1:hero-1",
      }),
    ).toThrow("power cure can only be used once per turn");
  });

  it("reserves the turn even when the Cure roll fails", () => {
    const first = executePowerCure(
      startedEncounter(),
      sessionWithConditions(["abatido", "tonto"]),
      request(curePower),
      () => 1,
    );

    expect(first.resolution.outcome).toBe("failure");
    expect(() =>
      executePowerCure(
        first.encounter,
        first.session,
        request(curePower, "move"),
        () => 20,
      ),
    ).toThrow("power cure can only be used once per turn");
    expect(first.encounter.actionsByParticipant["hero-1"].move).toBe(1);
  });

  it("allows a new Cure after the participant's next turn starts", () => {
    const first = executePowerCure(
      startedEncounter(),
      sessionWithConditions(["abatido", "tonto"]),
      request(curePower),
      () => 5,
    );
    let nextTurn = applyEncounterEvent(first.encounter, {
      type: "advance-turn",
    }).state;
    nextTurn = applyEncounterEvent(nextTurn, {
      type: "advance-turn",
    }).state;

    const second = executePowerCure(
      nextTurn,
      first.session,
      request(curePower, "move"),
      () => 5,
    );

    expect(second.resolution.outcome).toBe("success");
    expect(second.encounter.cureUseTurnByParticipant?.["hero-1"]).toBe(
      "2:hero-1",
    );
  });

  it("shares the same one-use ledger with automatic Estabilizar", () => {
    const first = executePowerCureStabilize(
      startedEncounter(),
      sessionWithConditions(["moribundo", "tonto"]),
      {
        power: stabilizingPower,
        actorId: "hero-1",
        targetId: "hero-2",
        rule: { effectId: "cura", actionType: "standard" },
      },
    );

    expect(() =>
      executePowerCure(
        first.encounter,
        first.session,
        request(curePower, "move"),
        () => 20,
      ),
    ).toThrow("power cure can only be used once per turn");
  });
});
