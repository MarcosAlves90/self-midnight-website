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
  executePowerReversible,
  type PowerReversibleUseRequest,
} from "./execute-power-reversible";

const reversible: ModifierInstance = {
  id: "reversible-1",
  modifierId: "reversivel",
  modifier: {
    id: "reversivel",
    name: "Reversível",
    type: "extra",
    costPerRank: 1,
    isFlat: true,
    appliesTo: ["aflicao"],
    description: "Remove o efeito à vontade.",
  },
};

const affectsOnlyObjects: ModifierInstance = {
  id: "affects-only-objects-1",
  modifierId: "afeta-apenas-objetos",
  modifier: {
    id: "afeta-apenas-objetos",
    name: "Afeta Apenas Objetos",
    type: "falha",
    costPerRank: 0,
    appliesTo: ["aflicao"],
    description: "Restringe o efeito a objetos.",
  },
};

const power: Power = {
  id: "reversible-power",
  name: "Laço reversível",
  effects: [
    {
      id: "aflicao",
      name: "Aflição",
      baseCost: 1,
      description: "Aplica uma condição.",
      category: "ataque",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: ["mental"],
  modifiers: [reversible],
};

const source = "power:reversible-power:effect:aflicao";

function startedEncounter(): EncounterState {
  let encounter = createEncounterState("encounter-1");
  for (const participant of [
    { id: "hero-1", label: "Herói", initiative: 10 },
    { id: "hero-2", label: "Alvo", initiative: 5 },
  ]) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant,
    }).state;
  }
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function sessionWithTrackedConsequences(): SessionState {
  let session = createSessionState();
  for (const participantId of ["hero-1", "hero-2"]) {
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId,
      kind: "character",
    }).state;
  }
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "affliction-1",
      participantId: "hero-2",
      conditionId: "atordoado",
      label: "Atordoado",
      components: ["condition"],
      source,
    },
  }).state;
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "other-affliction-1",
      participantId: "hero-2",
      conditionId: "tonto",
      label: "Tonto",
      components: ["condition"],
      source: "power:other-power:effect:aflicao",
    },
  }).state;
  session = applySessionEvent(session, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "weakened-1",
      participantId: "hero-2",
      traitId: "forca",
      points: 2,
      maximum: 5,
      source,
    },
  }).state;
  session = applySessionEvent(session, {
    type: "apply-temporary-modifier",
    modifier: {
      id: "damage-penalty-1",
      participantId: "hero-2",
      label: "Dano: penalidade de Resistência",
      value: -1,
      appliesTo: ["salvamento"],
      source: "damage-resistance",
      effectSource: source,
      duration: { kind: "until-recovery" },
    },
  }).state;
  return applySessionEvent(session, {
    type: "apply-temporary-modifier",
    modifier: {
      id: "other-modifier-1",
      participantId: "hero-2",
      label: "Outro efeito",
      value: 2,
      source: "power:other-power:effect:aflicao",
    },
  }).state;
}

function sessionWithObjectTrackedConsequence(): SessionState {
  let session = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero-1",
    kind: "character",
  }).state;
  session = applySessionEvent(session, {
    type: "register-participant",
    participantId: "object-1",
    kind: "object",
  }).state;
  return applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "object-affliction-1",
      participantId: "object-1",
      conditionId: "atordoado",
      label: "Atordoado",
      components: ["condition"],
      source,
    },
  }).state;
}

function request(
  overrides: Partial<PowerReversibleUseRequest> = {},
): PowerReversibleUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetId: "hero-2",
    rule: { effectId: "aflicao" },
    targetInRange: true,
    ...overrides,
  };
}

describe("executePowerReversible", () => {
  it("removes only tracked consequences from the selected effect as a free action", () => {
    const result = executePowerReversible(
      startedEncounter(),
      sessionWithTrackedConsequences(),
      request(),
    );

    expect(result.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "free",
    });
    expect(result.removedConditions.map((condition) => condition.id)).toEqual([
      "affliction-1",
    ]);
    expect(
      result.removedWeakenedTraits.map((weakenedTrait) => weakenedTrait.id),
    ).toEqual(["weakened-1"]);
    expect(
      result.removedTemporaryModifiers.map((modifier) => modifier.id),
    ).toEqual(["damage-penalty-1"]);
    expect(result.events.map((event) => event.type)).toEqual([
      "remove-condition",
      "remove-weakened-trait",
      "remove-temporary-modifier",
    ]);
    expect(result.session.participants["hero-2"]).toMatchObject({
      conditions: [expect.objectContaining({ id: "other-affliction-1" })],
      weakenedTraits: [],
      temporaryModifiers: [expect.objectContaining({ id: "other-modifier-1" })],
    });
  });

  it("requires explicit range evidence before consuming the action", () => {
    const encounter = startedEncounter();
    const session = sessionWithTrackedConsequences();

    expect(() =>
      executePowerReversible(
        encounter,
        session,
        request({ targetInRange: false }),
      ),
    ).toThrow("reversible target must be within effect range");
    expect(encounter).toEqual(startedEncounter());
    expect(session).toEqual(sessionWithTrackedConsequences());
  });

  it("requires the Reversible modifier and a tracked consequence", () => {
    expect(() =>
      executePowerReversible(
        startedEncounter(),
        sessionWithTrackedConsequences(),
        request({ power: { ...power, modifiers: [] } }),
      ),
    ).toThrow("power reversible requires reversivel modifier");

    let noTrackedEffect = createSessionState();
    for (const participantId of ["hero-1", "hero-2"]) {
      noTrackedEffect = applySessionEvent(noTrackedEffect, {
        type: "register-participant",
        participantId,
        kind: "character",
      }).state;
    }
    noTrackedEffect = applySessionEvent(noTrackedEffect, {
      type: "apply-condition",
      condition: {
        id: "other-condition-1",
        participantId: "hero-2",
        conditionId: "tonto",
        label: "Tonto",
        components: ["condition"],
        source: "power:other-power:effect:aflicao",
      },
    }).state;
    expect(() =>
      executePowerReversible(startedEncounter(), noTrackedEffect, request()),
    ).toThrow("reversible target has no tracked consequence");
  });

  it("rejects an object before removing its tracked consequence without Affects Objects", () => {
    const encounter = startedEncounter();
    const session = sessionWithObjectTrackedConsequence();

    expect(() =>
      executePowerReversible(
        encounter,
        session,
        request({ targetId: "object-1" }),
      ),
    ).toThrow("power reversible requires afeta-objetos for object target");
    expect(encounter.actionsByParticipant["hero-1"].free).toBe(1);
    expect(session.participants["object-1"].conditions).toHaveLength(1);
  });

  it("removes an object's tracked consequence when the power affects only objects", () => {
    const result = executePowerReversible(
      startedEncounter(),
      sessionWithObjectTrackedConsequence(),
      request({
        targetId: "object-1",
        power: { ...power, modifiers: [reversible, affectsOnlyObjects] },
      }),
    );

    expect(result.removedConditions.map((condition) => condition.id)).toEqual([
      "object-affliction-1",
    ]);
    expect(result.session.participants["object-1"].conditions).toEqual([]);
  });
});
