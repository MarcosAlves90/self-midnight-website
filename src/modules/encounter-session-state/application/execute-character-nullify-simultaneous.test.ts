import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Effect, ModifierInstance, Power } from "@/modules/powers";
import {
  executeCharacterNullifySimultaneous,
  listCharacterNullifySimultaneousOptions,
} from "./execute-character-nullify-simultaneous";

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
    id: "simultaneous-nullify",
    name: "Campo nulo amplo",
    rank: 5,
    descriptors: ["energia"],
    modifiers: [modifierInstance("simultaneo", ["nulificar"])],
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

function preciseNullifyPower(): Power {
  return nullifyPower({
    id: "precise-simultaneous-nullify",
    name: "Campo nulo preciso",
    modifiers: [
      modifierInstance("simultaneo", ["nulificar"]),
      modifierInstance("preciso-nulificar", ["nulificar"]),
    ],
  });
}

function ordinaryNullifyPower(): Power {
  return nullifyPower({
    id: "ordinary-nullify",
    name: "Campo nulo unitário",
    modifiers: [],
  });
}

function targetPower(
  id: string,
  effectId: string,
  name: string,
  overrides: Partial<Power> = {},
): Power {
  return {
    id,
    name,
    rank: 4,
    descriptors: ["energia"],
    modifiers: [],
    effects: [effect(effectId, name)],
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

function request(
  targetPowers: Power[] = [
    targetPower("barrier", "protecao", "Proteção"),
    targetPower("speed", "velocidade", "Velocidade"),
  ],
  actorPower: Power = nullifyPower(),
) {
  return {
    actorId: "actor",
    targetId: "target",
    powerId: actorPower.id,
    effectId: "nulificar",
    actorCharacter: character("actor", [actorPower, ordinaryNullifyPower()]),
    targetCharacter: character("target", targetPowers),
  };
}

describe("character Simultaneous Nullify encounter integration", () => {
  it("lists only Simultaneous Nullify powers and every compatible non-Innate effect", () => {
    const options = listCharacterNullifySimultaneousOptions(
      character("actor", [nullifyPower(), ordinaryNullifyPower()]),
      [
        {
          participantId: "target",
          label: "target",
          character: character("target", [
            targetPower("barrier", "protecao", "Proteção"),
            targetPower("speed", "velocidade", "Velocidade"),
            targetPower("innate", "inato", "Inato", {
              modifiers: [modifierInstance("inato", ["inato"])],
            }),
            targetPower("magic", "protecao", "Proteção mágica", {
              descriptors: ["magia"],
            }),
          ]),
        },
      ],
    );

    expect(options.attacks).toEqual([
      expect.objectContaining({
        powerId: "simultaneous-nullify",
        effectId: "nulificar",
        rank: 5,
        range: "ranged",
        resistance: "vontade",
        precise: false,
      }),
    ]);
    expect(options.targets).toEqual([
      expect.objectContaining({
        participantId: "target",
        effects: [
          expect.objectContaining({
            powerId: "barrier",
            effectId: "protecao",
            targetEffectId: "barrier::protecao",
          }),
          expect.objectContaining({
            powerId: "speed",
            effectId: "velocidade",
            targetEffectId: "speed::velocidade",
          }),
        ],
      }),
    ]);
  });

  it("marks Precise and exposes stable target-effect identifiers", () => {
    const options = listCharacterNullifySimultaneousOptions(
      character("actor", [preciseNullifyPower()]),
      [
        {
          participantId: "target",
          label: "target",
          character: character("target", [
            targetPower("barrier", "protecao", "Proteção"),
            targetPower("speed", "velocidade", "Velocidade"),
          ]),
        },
      ],
    );

    expect(options.attacks).toEqual([
      expect.objectContaining({
        powerId: "precise-simultaneous-nullify",
        precise: true,
      }),
    ]);
    expect(
      options.targets[0]?.effects.map((effect) => effect.targetEffectId),
    ).toEqual(["barrier::protecao", "speed::velocidade"]);
  });

  it("performs one attack and independent oppositions for the complete server-derived effect set", () => {
    const roll = vi
      .fn()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20);

    const result = executeCharacterNullifySimultaneous(
      startedEncounter(),
      session(),
      request(),
      roll,
    );

    expect(result.summary).toMatchObject({
      actorId: "actor",
      targetId: "target",
      powerId: "simultaneous-nullify",
      effectId: "nulificar",
      outcome: "resolved",
      attackTotal: 16,
      defenseClass: 13,
      criticalHit: false,
    });
    expect(result.summary.targets).toHaveLength(2);
    expect(result.summary.targets.map((target) => target.outcome)).toEqual([
      "nullified",
      "not-nullified",
    ]);
    expect(result.summary.targets.map((target) => target.powerId)).toEqual([
      "barrier",
      "speed",
    ]);
    expect(roll).toHaveBeenCalledTimes(5);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("consumes the action but performs no opposition after an attack miss", () => {
    const roll = vi.fn().mockReturnValueOnce(1);
    const result = executeCharacterNullifySimultaneous(
      startedEncounter(),
      session(),
      request(),
      roll,
    );

    expect(result.summary.outcome).toBe("miss");
    expect(result.summary.targets).toEqual([]);
    expect(roll).toHaveBeenCalledTimes(1);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("keeps distinct target powers when their effect ids are equal", () => {
    const result = executeCharacterNullifySimultaneous(
      startedEncounter(),
      session(),
      request([
        targetPower("barrier", "protecao", "Proteção"),
        targetPower("shield", "protecao", "Escudo"),
      ]),
      () => 20,
    );

    expect(result.summary.targets).toHaveLength(2);
    expect(result.summary.targets.map((target) => target.powerId)).toEqual([
      "barrier",
      "shield",
    ]);
  });

  it("allows Precise to resolve only the selected server-derived effects", () => {
    const roll = vi.fn(() => 20);
    const result = executeCharacterNullifySimultaneous(
      startedEncounter(),
      session(),
      {
        ...request(undefined, preciseNullifyPower()),
        targetEffectIds: ["barrier::protecao"],
      },
      roll,
    );

    expect(result.summary.targets).toHaveLength(1);
    expect(result.summary.targets[0]).toMatchObject({
      powerId: "barrier",
      effectId: "protecao",
      outcome: "nullified",
    });
    expect(roll).toHaveBeenCalledTimes(3);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects missing, duplicate, or forged Precise target effects before rolling", () => {
    for (const targetEffectIds of [
      undefined,
      [],
      ["barrier::protecao", "barrier::protecao"],
      ["missing::effect"],
    ]) {
      const roll = vi.fn();

      expect(() =>
        executeCharacterNullifySimultaneous(
          startedEncounter(),
          session(),
          {
            ...request(undefined, preciseNullifyPower()),
            ...(targetEffectIds === undefined ? {} : { targetEffectIds }),
          },
          roll,
        ),
      ).toThrow(/precis|effect|available/i);
      expect(roll).not.toHaveBeenCalled();
    }
  });

  it("rejects a client-provided subset when Precise is absent", () => {
    const roll = vi.fn();

    expect(() =>
      executeCharacterNullifySimultaneous(
        startedEncounter(),
        session(),
        {
          ...request(),
          targetEffectIds: ["barrier::protecao"],
        },
        roll,
      ),
    ).toThrow(/precise|selection|target effect/i);
    expect(roll).not.toHaveBeenCalled();
  });

  it("rejects a non-Simultaneous power before rolling", () => {
    const roll = vi.fn();

    expect(() =>
      executeCharacterNullifySimultaneous(
        startedEncounter(),
        session(),
        {
          ...request(),
          powerId: "ordinary-nullify",
        },
        roll,
      ),
    ).toThrow(/simultaneous/i);
    expect(roll).not.toHaveBeenCalled();
  });
});

it("interrupts a shared array when one projected Simultaneous target is nullified", () => {
  const dynamic = modifierInstance("efeito-alternativo-dinamico", []);
  const speed = targetPower("speed", "velocidade", "Velocidade", {
    modifiers: [dynamic], effects: [{ ...effect("velocidade", "Velocidade"), duration: "sustentado", action: "livre" }],
  });
  const barrier = targetPower("barrier", "protecao", "Proteção", {
    modifiers: [dynamic], alternatives: [speed], effectOptions: { protecao: { duration: "continuo" } },
  });
  const encounter = { ...startedEncounter(), dynamicArrayHistory: [{
    actorId: "target", arrayId: "barrier", round: 1, points: 3,
    entries: [{ powerId: "barrier", effectId: "protecao", rank: 2 },
      { powerId: "speed", effectId: "velocidade", rank: 1 }],
  }] };
  const before = session();
  const stored = { ...before, participants: { ...before.participants, target: {
    ...before.participants.target,
    movementEffects: [{ powerId: "speed", effectId: "velocidade" as const, label: "Velocidade",
      rank: 1, mode: "ground" as const, duration: "sustentado" as const, status: "active" as const, maintainedRound: 1 }],
    protectionEffects: [{ powerId: "barrier", label: "Proteção", rank: 2, impervious: 0,
      duration: "continuo" as const, status: "active" as const }],
  } } };
  const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(20).mockReturnValueOnce(1)
    .mockReturnValueOnce(1).mockReturnValueOnce(20);
  const result = executeCharacterNullifySimultaneous(encounter, stored, request([barrier]), roll);
  expect(result.summary.targets.map((target) => [target.powerId, target.outcome])).toEqual([
    ["barrier", "nullified"], ["speed", "not-nullified"],
  ]);
  expect(result.session.participants.target.protectionEffects?.[0].status).toBe("interrupted");
  expect(result.session.participants.target.movementEffects?.[0].status).toBe("interrupted");
  expect(result.encounter.nullifySuppressions).toBeUndefined();
});
