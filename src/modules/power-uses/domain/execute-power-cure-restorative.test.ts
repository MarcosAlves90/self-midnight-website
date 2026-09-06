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
  executePowerCureRestorative,
  type PowerCureRestorativeUseRequest,
} from "./execute-power-cure-restorative";

const restorative: ModifierInstance = {
  id: "modifier-restorative-1",
  modifierId: "restaurativo",
  modifier: {
    id: "restaurativo",
    name: "Restaurativo",
    type: "extra",
    costPerRank: 1,
    appliesTo: ["cura"],
    description: "Restaura pontos removidos por Enfraquecer.",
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
    description: "Permite contra-atacar Incurável.",
  },
};

const affectsOnlyObjects: ModifierInstance = {
  id: "modifier-affects-only-objects-1",
  modifierId: "afeta-apenas-objetos",
  modifier: {
    id: "afeta-apenas-objetos",
    name: "Afeta Apenas Objetos",
    type: "falha",
    costPerRank: 0,
    appliesTo: ["cura"],
    description: "Restringe a Cura a objetos.",
  },
};

const restorativePower: Power = {
  id: "power-restorative-1",
  name: "Cura Restauradora",
  effects: [
    {
      id: "cura",
      name: "Cura",
      baseCost: 2,
      description: "Restaura pontos perdidos.",
      category: "geral",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
  rank: 3,
  descriptors: [],
  modifiers: [restorative],
};

function startedEncounter(): EncounterState {
  let encounter = createEncounterState("encounter-1");
  for (const participant of [
    { id: "hero-1", label: "Herói", initiative: 10 },
    { id: "hero-2", label: "Aliado", initiative: 5 },
  ]) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant,
    }).state;
  }
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function sessionWithWeakenedTrait(
  points = 5,
  incurable = false,
  descriptors?: readonly string[],
): SessionState {
  let session = applySessionEvent(createSessionState(), {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "weakened-strength-1",
      participantId: "hero-2",
      traitId: "forca",
      points,
      maximum: 5,
      source: "power:power-weaken-1:effect:enfraquecer",
      ...(incurable ? { incurable: true } : {}),
      ...(descriptors === undefined ? {} : { descriptors }),
    },
  }).state;
  return applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "actor-alert-1",
      participantId: "hero-1",
      conditionId: "alerta",
      label: "Alerta",
      components: ["condition"],
    },
  }).state;
}

function sessionWithoutWeakenedTrait(): SessionState {
  return applySessionEvent(sessionWithWeakenedTrait(), {
    type: "remove-weakened-trait",
    participantId: "hero-2",
    weakenedTraitId: "weakened-strength-1",
  }).state;
}

function sessionWithObjectWeakenedTrait(points = 2): SessionState {
  let session = sessionWithWeakenedTrait();
  session = applySessionEvent(session, {
    type: "register-participant",
    participantId: "object-1",
    kind: "object",
  }).state;
  return applySessionEvent(session, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "weakened-toughness-object-1",
      participantId: "object-1",
      traitId: "toughness",
      points,
      maximum: 5,
      source: "power:power-weaken-1:effect:enfraquecer",
      recoveryPolicy: "manual",
    },
  }).state;
}

function request(
  power: Power = restorativePower,
  overrides: Partial<PowerCureRestorativeUseRequest> = {},
): PowerCureRestorativeUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetId: "hero-2",
    traitId: "forca",
    rule: { effectId: "cura", actionType: "standard" },
    ...overrides,
  };
}

describe("executePowerCureRestorative", () => {
  it("restores only up to the Healing rank and updates the same trait", () => {
    const result = executePowerCureRestorative(
      startedEncounter(),
      sessionWithWeakenedTrait(5),
      request(),
    );

    expect(result.status).toBe("restored");
    expect(result.restoredPoints).toBe(3);
    expect(result.remainingPoints).toBe(2);
    expect(result.events).toEqual([
      {
        type: "apply-weakened-trait",
        weakenedTrait: expect.objectContaining({
          id: "weakened-strength-1",
          points: 2,
        }),
      },
    ]);
    expect(result.session.participants["hero-2"].weakenedTraits).toEqual([
      expect.objectContaining({ id: "weakened-strength-1", points: 2 }),
    ]);
  });

  it("removes the trait ledger when all points are restored", () => {
    const result = executePowerCureRestorative(
      startedEncounter(),
      sessionWithWeakenedTrait(2),
      request(),
    );

    expect(result.restoredPoints).toBe(2);
    expect(result.remainingPoints).toBe(0);
    expect(result.weakenedTrait).toBeNull();
    expect(result.events).toEqual([
      {
        type: "remove-weakened-trait",
        participantId: "hero-2",
        weakenedTraitId: "weakened-strength-1",
      },
    ]);
    expect(result.session.participants["hero-2"].weakenedTraits).toEqual([]);
  });

  it("blocks Incurable without Persistent before consuming the action", () => {
    const encounter = startedEncounter();

    expect(() =>
      executePowerCureRestorative(
        encounter,
        sessionWithWeakenedTrait(5, true),
        request(),
      ),
    ).toThrow("requires persistente");
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
  });

  it("allows Persistent Healing to restore an Incurable trait", () => {
    const power = { ...restorativePower, modifiers: [restorative, persistent] };
    const result = executePowerCureRestorative(
      startedEncounter(),
      sessionWithWeakenedTrait(5, true),
      request(power),
    );

    expect(result.restoredPoints).toBe(3);
    expect(result.session.participants["hero-2"].weakenedTraits).toEqual([
      expect.objectContaining({ incurable: true, points: 2 }),
    ]);
  });

  it("rejects a missing trait or Restorative extra before acting", () => {
    const encounter = startedEncounter();
    expect(() =>
      executePowerCureRestorative(
        encounter,
        sessionWithoutWeakenedTrait(),
        request({ ...restorativePower, modifiers: [] }),
      ),
    ).toThrow("requires restaurativo");
    expect(() =>
      executePowerCureRestorative(
        encounter,
        sessionWithoutWeakenedTrait(),
        request(),
      ),
    ).toThrow("has no weakened trait");
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
  });

  it("restores a loss when Healing shares a normalized descriptor", () => {
    const result = executePowerCureRestorative(
      startedEncounter(),
      sessionWithWeakenedTrait(5, false, ["DOENÇA"]),
      request({ ...restorativePower, descriptors: [" doenca "] }),
    );

    expect(result.restoredPoints).toBe(3);
  });

  it("rejects an incompatible descriptor before consuming the action", () => {
    const encounter = startedEncounter();

    expect(() =>
      executePowerCureRestorative(
        encounter,
        sessionWithWeakenedTrait(5, false, ["doença"]),
        request({ ...restorativePower, descriptors: ["magia"] }),
      ),
    ).toThrow("descriptors do not match");
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
  });

  it("does not treat a descriptorless Healing as matching a described loss", () => {
    expect(() =>
      executePowerCureRestorative(
        startedEncounter(),
        sessionWithWeakenedTrait(5, false, ["doença"]),
        request(),
      ),
    ).toThrow("descriptors do not match");
  });

  it("rejects an object before restoring it without Affects Objects", () => {
    const encounter = startedEncounter();
    const session = sessionWithObjectWeakenedTrait();

    expect(() =>
      executePowerCureRestorative(
        encounter,
        session,
        request(restorativePower, {
          targetId: "object-1",
          traitId: "toughness",
        }),
      ),
    ).toThrow(
      "power cure restorative requires afeta-objetos for object target",
    );
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
    expect(session.participants["object-1"].weakenedTraits).toHaveLength(1);
  });

  it("restores an object explicitly when the power affects only objects", () => {
    const power = {
      ...restorativePower,
      modifiers: [restorative, affectsOnlyObjects],
    };
    const result = executePowerCureRestorative(
      startedEncounter(),
      sessionWithObjectWeakenedTrait(),
      request(power, { targetId: "object-1", traitId: "toughness" }),
    );

    expect(result.restoredPoints).toBe(2);
    expect(result.weakenedTrait).toBeNull();
  });

  it("rejects a character when the power affects only objects", () => {
    const encounter = startedEncounter();
    const power = {
      ...restorativePower,
      modifiers: [restorative, affectsOnlyObjects],
    };

    expect(() =>
      executePowerCureRestorative(
        encounter,
        sessionWithWeakenedTrait(),
        request(power),
      ),
    ).toThrow("power cure restorative affects only objects");
    expect(encounter.actionsByParticipant["hero-1"].standard).toBe(1);
  });
});
