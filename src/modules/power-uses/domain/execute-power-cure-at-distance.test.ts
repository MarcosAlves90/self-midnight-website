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
  executePowerCureAtDistance,
  type PowerCureAtDistanceUseRequest,
} from "./execute-power-cure";

const rangedCurePower: Power = {
  id: "power-cure-ranged-1",
  name: "Cura Remota",
  effects: [
    {
      id: "cura",
      name: "Cura",
      baseCost: 3,
      description: "Cura à distância.",
      category: "geral",
      action: "padrao",
      range: "distancia",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: ["biológico"],
  modifiers: [],
};

const closeCurePower: Power = {
  ...rangedCurePower,
  id: "power-cure-close-1",
  effects: [{ ...rangedCurePower.effects[0], range: "perto" }],
};

const objectRangedCurePower: Power = {
  ...rangedCurePower,
  id: "power-cure-ranged-objects-1",
  modifiers: [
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
  power: Power = rangedCurePower,
  touch: PowerCureAtDistanceUseRequest["touch"] = {
    kind: "attack",
    targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
    modifiers: [],
  },
): PowerCureAtDistanceUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetId: "hero-2",
    rule: { effectId: "cura", actionType: "standard" },
    modifiers: [],
    touch,
  };
}

describe("executePowerCureAtDistance", () => {
  it("resolves the touch attack and Cure with two rolls but one action", () => {
    const roller = vi.fn(() => 20);

    const result = executePowerCureAtDistance(
      createStartedEncounter(),
      createDamagedSession(),
      request(),
      roller,
    );

    expect(roller).toHaveBeenCalledTimes(2);
    expect(result.touch).toMatchObject({ kind: "attack" });
    expect(result.cure?.resolution.outcome).toBe("success");
    expect(result.cure?.healed).toBe(1);
    expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
    expect(result.session.participants["hero-2"].conditions).toHaveLength(0);
  });

  it("consumes and records the Cure action on a failed touch without rolling Cure", () => {
    const roller = vi.fn(() => 1);

    const result = executePowerCureAtDistance(
      createStartedEncounter(),
      createDamagedSession(),
      request(),
      roller,
    );

    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.touch).toMatchObject({
      kind: "attack",
      resolution: { outcome: "miss" },
    });
    expect(result.cure).toBeNull();
    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
    expect(result.encounter.cureUseTurnByParticipant?.["hero-1"]).toBe(
      "1:hero-1",
    );
    expect(result.session.participants["hero-2"].conditions).toHaveLength(1);
  });

  it("allows an explicit automatic touch decision for a cooperative immobile target", () => {
    const roller = vi.fn(() => 20);

    const result = executePowerCureAtDistance(
      createStartedEncounter(),
      createDamagedSession(),
      request(rangedCurePower, {
        kind: "automatic",
        reason: "cooperative-immobile",
      }),
      roller,
    );

    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.touch).toEqual({
      kind: "automatic",
      reason: "cooperative-immobile",
    });
    expect(result.cure?.healed).toBe(1);
  });

  it("requires Affects Objects before rolling a touch attack against an object", () => {
    const roller = vi.fn(() => 20);
    const requestForObject = { ...request(), targetId: "object-1" };

    expect(() =>
      executePowerCureAtDistance(
        createStartedEncounter(),
        createObjectDamagedSession(),
        requestForObject,
        roller,
      ),
    ).toThrow(
      "power cure at distance requires afeta-objetos for object target",
    );
    expect(roller).not.toHaveBeenCalled();
  });

  it("heals an object after a successful ranged touch with Affects Objects", () => {
    const result = executePowerCureAtDistance(
      createStartedEncounter(),
      createObjectDamagedSession(),
      { ...request(objectRangedCurePower), targetId: "object-1" },
      () => 20,
    );

    expect(result.cure?.healed).toBe(1);
    expect(result.session.participants["object-1"].conditions).toEqual([]);
  });

  it("rejects non-ranged Cure before consulting the roller", () => {
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerCureAtDistance(
        createStartedEncounter(),
        createDamagedSession(),
        request(closeCurePower),
        roller,
      ),
    ).toThrow("power cure at distance requires distance range");
    expect(roller).not.toHaveBeenCalled();
  });

  it("keeps the once-per-turn guard before the second touch roll", () => {
    const encounter = createStartedEncounter();
    const session = createDamagedSession();
    const first = executePowerCureAtDistance(
      encounter,
      session,
      request(),
      () => 1,
    );
    const roller = vi.fn(() => 20);

    expect(() =>
      executePowerCureAtDistance(
        first.encounter,
        first.session,
        request(rangedCurePower, {
          kind: "attack",
          targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
          modifiers: [],
        }),
        roller,
      ),
    ).toThrow("power cure can only be used once per turn");
    expect(roller).not.toHaveBeenCalled();
  });
});
