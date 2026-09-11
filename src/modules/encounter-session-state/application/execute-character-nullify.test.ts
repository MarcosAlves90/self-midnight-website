import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  createCharacterNullifyBroadAuthorization,
  executeCharacterNullify,
  listCharacterNullifyOptions,
} from "./execute-character-nullify";

const attributes = [
  ["FOR", 1],
  ["VIG", 2],
  ["AGI", 3],
  ["DES", 4],
  ["LUT", 5],
  ["INT", 0],
  ["PRO", 1],
  ["PRE", 0],
].map(([id, value]) => ({
  id: String(id),
  name: String(id),
  abbreviation: String(id),
  color: "",
  value: Number(value),
  type: "attribute" as const,
}));

const effect = (
  id: string,
  name: string,
  overrides: Partial<Effect> = {},
): Effect => ({
  id,
  name,
  baseCost: 1,
  description: "",
  category: "defesa",
  action: "nenhuma",
  range: "pessoal",
  duration: "permanente",
  ...overrides,
});

function modifierInstance(
  modifierId: string,
  appliesTo: string[],
): ModifierInstance {
  return {
    id: `${modifierId}-1`,
    modifierId,
    modifier: {
      id: modifierId,
      name: modifierId,
      type: "extra",
      costPerRank: 1,
      description: "",
      appliesTo,
    },
    appliesTo,
  };
}

function nullifyPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "nullify",
    name: "Campo nulo",
    rank: 5,
    descriptors: ["energia"],
    modifiers: [],
    effects: [
      effect("nulificar", "Nulificar", {
        category: "controle",
        action: "padrao",
        range: "distancia",
        duration: "instantaneo",
      }),
    ],
    ...overrides,
  };
}

function targetPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "barrier",
    name: "Barreira",
    rank: 4,
    descriptors: ["energia"],
    modifiers: [],
    effects: [effect("protecao", "Proteção")],
    ...overrides,
  };
}

function character(id: string, powers: Power[]): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: structuredClone(attributes),
    skills: [],
    powers,
    advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    },
    customDescriptors: [],
  };
}

function startedEncounter() {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor", 20],
    ["target", 10],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label: id, initiative, characterId: `char-${id}` },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session() {
  let state = createSessionState();
  for (const id of ["actor", "target"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

function request() {
  return {
    actorId: "actor",
    targetId: "target",
    powerId: "nullify",
    effectId: "nulificar",
    targetPowerId: "barrier",
    targetEffectId: "protecao",
    actorCharacter: character("actor", [nullifyPower()]),
    targetCharacter: character("target", [targetPower()]),
  };
}

describe("character Nullify encounter integration", () => {
  it("lists only ordinary Nullify powers and compatible non-Innate target effects", () => {
    const actor = character("actor", [
      nullifyPower(),
      nullifyPower({
        id: "concentrated",
        name: "Campo concentrado",
        modifiers: [modifierInstance("concentracao-nulificar", ["nulificar"])],
      }),
    ]);
    const target = character("target", [
      targetPower(),
      targetPower({ id: "mystic", descriptors: ["magia"] }),
      targetPower({
        id: "innate",
        modifiers: [modifierInstance("inato", ["protecao"])],
      }),
    ]);

    const options = listCharacterNullifyOptions(actor, [
      { participantId: "target", label: "target", character: target },
    ]);

    expect(options.attacks).toEqual([
      expect.objectContaining({
        powerId: "nullify",
        effectId: "nulificar",
        rank: 5,
        range: "ranged",
        resistance: "vontade",
      }),
    ]);
    expect(options.targets).toEqual([
      {
        participantId: "target",
        label: "target",
        effects: [
          expect.objectContaining({
            powerId: "barrier",
            effectId: "protecao",
            rank: 4,
            descriptors: ["energia"],
            compatiblePowerIds: ["nullify"],
          }),
        ],
      },
    ]);
  });

  it("derives Dexterity and projected Will, then resolves the canonical Nullify opposition", () => {
    const roll = vi
      .fn()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(1);
    const result = executeCharacterNullify(
      startedEncounter(),
      session(),
      request(),
      roll,
    );

    expect(result.summary).toMatchObject({
      actorId: "actor",
      targetId: "target",
      powerId: "nullify",
      effectId: "nulificar",
      targetPowerId: "barrier",
      targetEffectId: "protecao",
      outcome: "nullified",
      attackTotal: 16,
      defenseClass: 13,
      targetResistance: 4,
      targetResistanceKind: "vontade",
      targetEffect: {
        rank: 4,
        descriptors: ["energia"],
      },
      counter: {
        winner: "first",
        firstTotal: 15,
        secondTotal: 5,
      },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.session.participants.target).toBeDefined();
  });

  it("resolves a miss without running the effect opposition", () => {
    const roll = vi.fn().mockReturnValueOnce(1);
    const result = executeCharacterNullify(
      startedEncounter(),
      session(),
      request(),
      roll,
    );

    expect(result.summary.outcome).toBe("miss");
    expect(result.summary.counter).toBeNull();
    expect(roll).toHaveBeenCalledTimes(1);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects an effect that is not owned by the selected target sheet", () => {
    expect(() =>
      executeCharacterNullify(startedEncounter(), session(), {
        ...request(),
        targetEffectId: "forged-effect",
      }),
    ).toThrow(/target effect/i);
  });

  it("rejects an actor outside the active turn before consuming an action", () => {
    expect(() =>
      executeCharacterNullify(startedEncounter(), session(), {
        ...request(),
        actorId: "target",
        targetId: "actor",
      }),
    ).toThrow(/active participant/i);
  });

  it("lists incompatible descriptor effects only when the scene authorizes Broad", () => {
    const broadPower = nullifyPower({
      id: "broad-nullify",
      descriptors: ["magia"],
      modifiers: [modifierInstance("amplo", ["nulificar"])],
    });
    const target = character("target", [
      targetPower({ id: "technology", descriptors: ["tecnologia"] }),
    ]);
    const targetInput = [
      { participantId: "target", label: "target", character: target },
    ];

    expect(
      listCharacterNullifyOptions(character("actor", [broadPower]), targetInput)
        .targets,
    ).toEqual([]);
    expect(
      listCharacterNullifyOptions(
        character("actor", [broadPower]),
        targetInput,
        { allowBroad: true },
      ).targets,
    ).toEqual([
      expect.objectContaining({
        effects: [
          expect.objectContaining({
            powerId: "technology",
            effectId: "protecao",
            compatiblePowerIds: [],
            broadCompatiblePowerIds: ["broad-nullify"],
          }),
        ],
      }),
    ]);
  });

  it("derives a server-scoped Broad authorization and resolves an incompatible target", () => {
    const broadPower = nullifyPower({
      id: "broad-nullify",
      descriptors: ["magia"],
      modifiers: [modifierInstance("amplo", ["nulificar"])],
    });
    const target = character("target", [
      targetPower({ id: "technology", descriptors: ["tecnologia"] }),
    ]);
    const broadAuthorization = createCharacterNullifyBroadAuthorization(
      "admin-1",
      broadPower,
      "nulificar",
      target,
      "technology",
      "protecao",
    );
    expect(broadAuthorization).toEqual({
      descriptor: "magia",
      effectIds: ["protecao"],
    });

    const roll = vi
      .fn()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(1);
    const result = executeCharacterNullify(
      startedEncounter(),
      session(),
      {
        ...request(),
        powerId: "broad-nullify",
        actorCharacter: character("actor", [broadPower]),
        targetCharacter: target,
        targetPowerId: "technology",
        broadAuthorization,
      },
      roll,
    );

    expect(result.summary.outcome).toBe("nullified");
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects an incompatible Broad target without a server authorization before rolling", () => {
    const broadPower = nullifyPower({
      id: "broad-nullify",
      descriptors: ["magia"],
      modifiers: [modifierInstance("amplo", ["nulificar"])],
    });
    const roll = vi.fn();

    expect(() =>
      executeCharacterNullify(
        startedEncounter(),
        session(),
        {
          ...request(),
          powerId: "broad-nullify",
          actorCharacter: character("actor", [broadPower]),
          targetCharacter: character("target", [
            targetPower({ id: "technology", descriptors: ["tecnologia"] }),
          ]),
          targetPowerId: "technology",
        },
        roll,
      ),
    ).toThrow(/descriptor|authorization/i);
    expect(roll).not.toHaveBeenCalled();
  });

  it("does not derive Broad authorization without scene authority or with an ambiguous descriptor", () => {
    const broadPower = nullifyPower({
      id: "broad-nullify",
      descriptors: ["magia", "arcana"],
      modifiers: [modifierInstance("amplo", ["nulificar"])],
    });
    const target = character("target", [
      targetPower({ id: "technology", descriptors: ["tecnologia"] }),
    ]);

    expect(
      createCharacterNullifyBroadAuthorization(
        "",
        broadPower,
        "nulificar",
        target,
        "technology",
        "protecao",
      ),
    ).toBeUndefined();
    expect(
      createCharacterNullifyBroadAuthorization(
        "admin-1",
        broadPower,
        "nulificar",
        target,
        "technology",
        "protecao",
      ),
    ).toBeUndefined();
  });
});
