import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
  declarePowerAttackManeuver,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterDamageMultiattack,
  listCharacterDamageMultiattackOptions,
} from "./execute-character-damage-multiattack";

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

function multiattackPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "multi-blast",
    name: "Rajada múltipla",
    rank: 5,
    descriptors: [],
    modifiers: [
      {
        id: "multiattack-1",
        modifierId: "multiataque",
        modifier: {
          id: "multiataque",
          name: "Multiataque",
          type: "extra",
          costPerRank: 1,
          description: "Atinge múltiplos alvos.",
        },
      },
    ],
    effects: [
      {
        id: "dano",
        name: "Dano",
        baseCost: 1,
        description: "Dano físico",
        category: "ataque",
        action: "padrao",
        range: "distancia",
        duration: "instantaneo",
      },
    ],
    ...overrides,
  };
}

function ordinaryPower(): Power {
  return multiattackPower({
    id: "ordinary-blast",
    name: "Rajada comum",
    modifiers: [],
  });
}

function character(
  id: string,
  power = multiattackPower(),
  defenseOverrides: Partial<CharacterDocument["defenses"]> = {},
): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: structuredClone(attributes),
    skills: [],
    powers: [power],
    advantages: [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
      ...defenseOverrides,
    },
    customDescriptors: [],
  };
}

function startedEncounter() {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor", 20],
    ["target-1", 10],
    ["target-2", 1],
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
  for (const id of ["actor", "target-1", "target-2"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

function withWeakenedAttackAbility(
  state: ReturnType<typeof createSessionState>,
  abilityId: "DES" | "LUT",
  points = 3,
) {
  return applySessionEvent(state, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: `weakened:${abilityId}`,
      participantId: "actor",
      traitId: abilityId,
      points,
      maximum: 5,
    },
  }).state;
}

function withAid(
  state: ReturnType<typeof createSessionState>,
  targetId: string,
) {
  return applySessionEvent(state, {
    type: "apply-temporary-modifier",
    modifier: {
      id: `aid:${targetId}`,
      participantId: "actor",
      label: "Aid",
      value: 2,
      appliesTo: ["ataque"],
      appliesToDescriptors: [targetId],
      consumption: "next-applicable-check",
      source: "aid",
    },
  }).state;
}

function request(
  overrides: Partial<
    Parameters<typeof executeCharacterDamageMultiattack>[2]
  > = {},
) {
  return {
    actorId: "actor",
    targetIds: ["target-1", "target-2"],
    powerId: "multi-blast",
    effectId: "dano",
    actorCharacter: character("actor"),
    targetCharacters: {
      "target-1": character("target-1", multiattackPower(), { esquiva: 20 }),
      "target-2": character("target-2"),
    },
    ...overrides,
  };
}

describe("character Multiattack Damage encounter integration", () => {
  it("lists only isolated multiple-target Damage variants", () => {
    const area = multiattackPower({
      id: "area-multi-blast",
      modifiers: [
        ...multiattackPower().modifiers,
        {
          id: "area-1",
          modifierId: "area",
          modifier: {
            id: "area",
            name: "Área",
            type: "extra",
            costPerRank: 1,
            description: "",
          },
        },
      ],
    });

    expect(
      listCharacterDamageMultiattackOptions({
        powers: [multiattackPower(), ordinaryPower(), area],
      }),
    ).toEqual([
      {
        powerId: "multi-blast",
        effectId: "dano",
        label: "Rajada múltipla",
        rank: 5,
        range: "ranged",
      },
    ]);
  });

  it("resolves ordered independent attacks with the canonical target-count penalty", () => {
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1);

    const result = executeCharacterDamageMultiattack(
      startedEncounter(),
      session(),
      request(),
      rollD20,
    );

    expect(result.summary.mode).toBe("multiattack");
    expect(result.summary.targetIds).toEqual(["target-1", "target-2"]);
    expect(result.summary.attacks).toHaveLength(2);
    expect(result.summary.attacks[0]).toMatchObject({
      targetId: "target-1",
      outcome: "miss",
      attackTotal: 3,
      defenseClass: 33,
    });
    expect(result.summary.attacks[0].resistance).toBeUndefined();
    expect(result.summary.attacks[1]).toMatchObject({
      targetId: "target-2",
      outcome: "hit",
      attackTotal: 22,
      defenseClass: 13,
      resistance: {
        outcome: "failed",
        total: 3,
        difficultyClass: 25,
      },
    });
    expect(rollD20).toHaveBeenCalledTimes(3);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.session.participants["target-2"]?.conditions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          conditionId: "incapacitado",
          source: "damage-resistance",
        }),
      ]),
    );
  });

  it.each([
    ["fewer than two targets", ["target-1"]],
    ["duplicate targets", ["target-1", "target-1"]],
    ["self target", ["actor", "target-1"]],
  ] as const)("rejects %s before rolling", (_label, targetIds) => {
    const rollD20 = vi.fn();

    expect(() =>
      executeCharacterDamageMultiattack(
        startedEncounter(),
        session(),
        request({ targetIds }),
        rollD20,
      ),
    ).toThrow();
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects a power without the isolated Multiattack modifier", () => {
    expect(() =>
      executeCharacterDamageMultiattack(
        startedEncounter(),
        session(),
        request({
          powerId: "ordinary-blast",
          actorCharacter: character("actor", ordinaryPower()),
        }),
      ),
    ).toThrow(/Multiattack/i);
  });

  it("applies the Power Attack penalty to each Multiattack target", () => {
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(19)
      .mockReturnValueOnce(1);

    const result = executeCharacterDamageMultiattack(
      startedEncounter(),
      session(),
      request({ powerAttackPenalty: 1 }),
      rollD20,
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 1,
      effectiveDamageRank: 6,
      attacks: [
        { targetId: "target-1", outcome: "miss", attackTotal: 2 },
        {
          targetId: "target-2",
          outcome: "hit",
          attackTotal: 20,
          resistance: { difficultyClass: 21 },
        },
      ],
    });
    expect(result.encounter.participants.actor?.powerAttackManeuver).toEqual({
      penalty: 1,
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(rollD20).toHaveBeenCalledTimes(3);
  });

  it("reuses an active Power Attack posture when Multiattack omits the selection", () => {
    const encounter = declarePowerAttackManeuver(
      startedEncounter(),
      "actor",
      1,
    );
    const rollD20 = vi
      .fn()
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(19)
      .mockReturnValueOnce(1);

    const result = executeCharacterDamageMultiattack(
      encounter,
      session(),
      request(),
      rollD20,
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 1,
      effectiveDamageRank: 6,
      attacks: [
        { attackTotal: 2 },
        { attackTotal: 20, resistance: { difficultyClass: 21 } },
      ],
    });
    expect(result.encounter.participants.actor?.powerAttackManeuver).toEqual({
      penalty: 1,
    });
  });

  it("keeps a declared Multiattack Power Attack posture when every target misses", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1);

    const result = executeCharacterDamageMultiattack(
      startedEncounter(),
      session(),
      request({ powerAttackPenalty: 1 }),
      rollD20,
    );

    expect(result.summary.attacks.map((attack) => attack.outcome)).toEqual([
      "miss",
      "miss",
    ]);
    expect(result.encounter.participants.actor?.powerAttackManeuver).toEqual({
      penalty: 1,
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("rejects a conflicting active Multiattack Power Attack before rolling", () => {
    const encounter = declarePowerAttackManeuver(
      startedEncounter(),
      "actor",
      1,
    );
    const before = structuredClone(encounter);
    const rollD20 = vi.fn();

    expect(() =>
      executeCharacterDamageMultiattack(
        encounter,
        session(),
        request({ powerAttackPenalty: 0 }),
        rollD20,
      ),
    ).toThrow(/Power Attack cannot be changed/i);
    expect(rollD20).not.toHaveBeenCalled();
    expect(encounter).toEqual(before);
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
  });

  it("rejects a Power Attack selection above the current maneuver or attack-bonus limit", () => {
    const rollD20 = vi.fn();
    const advantagedActor = character("actor");
    advantagedActor.advantages = [
      { id: "power-attack", advantageId: "ataque_poderoso", ranks: 1 },
    ];

    expect(() =>
      executeCharacterDamageMultiattack(
        startedEncounter(),
        session(),
        request({ powerAttackPenalty: 3 }),
        rollD20,
      ),
    ).toThrow(/limit/i);
    expect(rollD20).not.toHaveBeenCalled();

    expect(() =>
      executeCharacterDamageMultiattack(
        startedEncounter(),
        session(),
        request({ actorCharacter: advantagedActor, powerAttackPenalty: 5 }),
        rollD20,
      ),
    ).toThrow(/limit/i);
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("session attack modifiers change a Multiattack check", () => {
    const state = withWeakenedAttackAbility(session(), "DES", 3);
    const targets = {
      "target-1": character("target-1", multiattackPower(), { esquiva: 30 }),
      "target-2": character("target-2", multiattackPower(), { esquiva: 30 }),
    };
    const rollD20 = vi.fn().mockReturnValue(10);

    const result = executeCharacterDamageMultiattack(
      startedEncounter(),
      state,
      request({ targetCharacters: targets }),
      rollD20,
    );

    expect(result.summary.attacks.map((attack) => attack.attackTotal)).toEqual([
      10, 10,
    ]);
    expect(result.session.participants.actor?.weakenedTraits).toEqual([
      expect.objectContaining({ traitId: "DES", points: 3, maximum: 5 }),
    ]);
    expect(rollD20).toHaveBeenCalledTimes(2);
  });

  it("rejects Power Attack after weakened attack rank lowers the available bonus", () => {
    const actor = character("actor");
    actor.attributes = actor.attributes.map((attribute) => ({
      ...attribute,
      value: attribute.id === "DES" ? 1 : attribute.value,
    }));
    const state = withWeakenedAttackAbility(session(), "DES", 3);
    const encounter = startedEncounter();
    const before = structuredClone({ encounter, state });
    const rollD20 = vi.fn().mockReturnValue(10);

    expect(() =>
      executeCharacterDamageMultiattack(
        encounter,
        state,
        request({ actorCharacter: actor, powerAttackPenalty: 1 }),
        rollD20,
      ),
    ).toThrow(/Power Attack tradeoff exceeds the available limit/i);
    expect(rollD20).not.toHaveBeenCalled();
    expect({ encounter, state }).toEqual(before);
  });

  it("caps shared Power Attack against the lowest target-specific attack bonus", () => {
    const state = applySessionEvent(session(), {
      type: "apply-condition",
      condition: {
        id: "target-1-prone",
        participantId: "target-1",
        conditionId: "prone",
        label: "Caído",
        components: ["movement", "attack"],
      },
    }).state;
    const encounter = startedEncounter();
    const before = structuredClone({ encounter, state });
    const rollD20 = vi.fn().mockReturnValue(10);

    expect(() =>
      executeCharacterDamageMultiattack(
        encounter,
        state,
        request({ powerAttackPenalty: 1 }),
        rollD20,
      ),
    ).toThrow(/Power Attack tradeoff exceeds the available limit/i);
    expect(rollD20).not.toHaveBeenCalled();
    expect({ encounter, state }).toEqual(before);
  });

  it("consumes Aid on the first matching Multiattack check only", () => {
    const state = withAid(session(), "target-1");
    const targets = {
      "target-1": character("target-1", multiattackPower(), { esquiva: 30 }),
      "target-2": character("target-2", multiattackPower(), { esquiva: 30 }),
    };
    const rollD20 = vi.fn().mockReturnValue(10);

    const result = executeCharacterDamageMultiattack(
      startedEncounter(),
      state,
      request({
        targetCharacters: targets,
        powerAttackPenalty: 1,
      }),
      rollD20,
    );

    expect(result.summary.attacks.map((attack) => attack.attackTotal)).toEqual([
      13, 11,
    ]);
    expect(result.session.participants.actor?.temporaryModifiers).toEqual([]);
    expect(result.engine.events).toContainEqual({
      type: "remove-temporary-modifier",
      participantId: "actor",
      modifierId: "aid:target-1",
    });
    expect(rollD20).toHaveBeenCalledTimes(2);
  });
});

it("uses a retained Aim and Feint only on the first actual Multiattack check", () => {
  let state = startedEncounter();
  for (const [participantId, x] of [
    ["actor", 0],
    ["target-1", 20],
    ["target-2", 5],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "set-position",
      participantId,
      position: { x, y: 0 },
    }).state;
  }
  const baseline = executeCharacterDamageMultiattack(
    state,
    session(),
    request(),
    () => 10,
  );
  const actor = state.participants.actor;
  const withAimAndFeint = {
    ...state,
    participants: {
      ...state.participants,
      actor: {
        ...actor,
        aimManeuver: { startedRound: 1, maintainedRound: 1 },
        feintManeuver: { targetId: "target-1", expiresAfterRound: 2 },
      },
    },
  };
  const result = executeCharacterDamageMultiattack(
    withAimAndFeint,
    session(),
    request(),
    () => 10,
  );
  expect(result.summary.attacks[0].attackTotal).toBe(
    baseline.summary.attacks[0].attackTotal + 2,
  );
  expect(result.summary.attacks[1].attackTotal).toBe(
    baseline.summary.attacks[1].attackTotal,
  );
  expect(result.encounter.participants.actor).not.toHaveProperty("aimManeuver");
  expect(result.encounter.participants.actor).not.toHaveProperty(
    "feintManeuver",
  );
});
