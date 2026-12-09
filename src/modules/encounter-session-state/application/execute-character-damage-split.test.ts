import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
  declarePowerAttackManeuver,
} from "@/modules/encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type TemporaryModifier,
} from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterDamageSplit,
  listCharacterDamageSplitOptions,
  type ExecuteCharacterDamageSplitRequest,
} from "./execute-character-damage-split";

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

const splitModifier = {
  id: "split-damage-1",
  modifierId: "dividido",
  modifier: {
    id: "dividido",
    name: "Dividido",
    type: "extra" as const,
    costPerRank: 1,
    isFlat: true,
    description: "Divide o efeito entre alvos.",
  },
};

function splitDamagePower(overrides: Partial<Power> = {}): Power {
  return {
    id: "power-split-damage-1",
    name: "Rajada dividida",
    rank: 5,
    descriptors: [],
    modifiers: [splitModifier],
    effects: [
      {
        id: "dano",
        name: "Dano",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "distancia",
        duration: "instantaneo",
      },
    ],
    ...overrides,
  };
}

function character(
  id: string,
  powers: Power[] = [],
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
    powers,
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

function startedEncounter(targetCount = 2) {
  let state = createEncounterState("encounter");
  const participants = [
    ["actor", 30],
    ["target-1", 20],
    ["target-2", 10],
    ["target-3", 5],
  ] as const;
  for (const [id, initiative] of participants.slice(0, targetCount + 1)) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label: id, initiative, characterId: `char-${id}` },
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session(targetCount = 2) {
  let state = createSessionState();
  const ids = ["actor", "target-1", "target-2", "target-3"].slice(
    0,
    targetCount + 1,
  );
  for (const id of ids) {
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

function withTemporaryModifier(
  state: ReturnType<typeof createSessionState>,
  modifier: TemporaryModifier,
) {
  return applySessionEvent(state, {
    type: "apply-temporary-modifier",
    modifier,
  }).state;
}

function targetCharacters(targetCount = 2) {
  return Object.fromEntries(
    ["target-1", "target-2", "target-3"]
      .slice(0, targetCount)
      .map((id) => [id, character(id)]),
  );
}

describe("character Split Damage encounter integration", () => {
  it("lists only supported Split Damage variants", () => {
    expect(
      listCharacterDamageSplitOptions({
        powers: [
          splitDamagePower(),
          splitDamagePower({
            id: "power-split-multiattack-damage-1",
            modifiers: [
              splitModifier,
              {
                ...splitModifier,
                id: "multiattack-1",
                modifierId: "multiataque",
              },
            ],
          }),
        ],
      }),
    ).toEqual([
      {
        powerId: "power-split-damage-1",
        effectId: "dano",
        label: "Rajada dividida",
        rank: 5,
        splitRank: 1,
        maxTargets: 2,
        range: "ranged",
      },
    ]);
  });

  it("resolves allocated ranks independently and spends one action", () => {
    const actor = character("actor", [splitDamagePower()]);
    const targetOne = character("target-1");
    const targetTwo = character("target-2", [], { esquiva: 20 });
    const actorBefore = structuredClone(actor);
    const targetOneBefore = structuredClone(targetOne);
    const targetTwoBefore = structuredClone(targetTwo);
    const roll = vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(1);

    const result = executeCharacterDamageSplit(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetIds: ["target-1", "target-2"],
        targetRanks: [2, 3],
        powerId: "power-split-damage-1",
        effectId: "dano",
        actorCharacter: actor,
        targetCharacters: { "target-1": targetOne, "target-2": targetTwo },
      },
      roll,
    );

    expect(result.summary).toMatchObject({
      mode: "split",
      targetIds: ["target-1", "target-2"],
      targetRanks: [2, 3],
      attacks: [
        {
          targetId: "target-1",
          rank: 2,
          outcome: "hit",
          defenseClass: 13,
          resistance: {
            outcome: "failed",
            difficultyClass: 17,
          },
        },
        { targetId: "target-2", rank: 3, outcome: "miss" },
      ],
    });
    expect(result.session.participants["target-1"]?.temporaryModifiers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: "damage-resistance",
          value: -1,
        }),
      ]),
    );
    expect(result.session.participants["target-2"]?.conditions ?? []).toEqual(
      [],
    );
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(actor).toEqual(actorBefore);
    expect(targetOne).toEqual(targetOneBefore);
    expect(targetTwo).toEqual(targetTwoBefore);
    expect(roll).toHaveBeenCalledTimes(2);
  });

  it("uses one die but the target-specific prone modifier in either selection order", () => {
    let scene = startedEncounter();
    for (const [participantId, x] of [["actor", 0], ["target-1", 5], ["target-2", -5]] as const) {
      scene = applyEncounterEvent(scene, {
        type: "set-position", participantId, position: { x, y: 0 },
      }).state;
    }
    let baseline = session();
    for (const participantId of ["target-1", "target-2"]) {
      baseline = applySessionEvent(baseline, {
        type: "apply-condition",
        condition: {
          id: `prone:${participantId}`, participantId, conditionId: "prone",
          label: "Caído", components: ["hindered"],
        },
      }).state;
    }
    baseline = applySessionEvent(baseline, {
      type: "register-participant", participantId: "target-1", kind: "character", proneFighting: true,
    }).state;
    const power = splitDamagePower();
    power.effects = power.effects.map((effect) => ({ ...effect, range: "perto" }));
    const request = {
      actorId: "actor", powerId: power.id, effectId: "dano",
      actorCharacter: character("actor", [power]),
      targetRanks: [2, 3], targetCharacters: targetCharacters(),
    };
    for (const targetIds of [["target-1", "target-2"], ["target-2", "target-1"]]) {
      const result = executeCharacterDamageSplit(scene, baseline, { ...request, targetIds }, () => 12);
      const trained = result.engine.attacks.find(({ targetId }) => targetId === "target-1")!;
      const normal = result.engine.attacks.find(({ targetId }) => targetId === "target-2")!;
      expect(trained.attack.resolution.check.request.d20).toBe(12);
      expect(normal.attack.resolution.check.request.d20).toBe(12);
      expect(normal.attack.resolution.check.total).toBe(trained.attack.resolution.check.total + 5);
      expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    }
  });

  it("rejects invalid allocation and capacity before rolling", () => {
    const roll = vi.fn().mockReturnValue(20);
    const request = {
      actorId: "actor",
      targetIds: ["target-1", "target-2"],
      targetRanks: [1, 1],
      powerId: "power-split-damage-1",
      effectId: "dano",
      actorCharacter: character("actor", [splitDamagePower()]),
      targetCharacters: targetCharacters(),
    };

    expect(() =>
      executeCharacterDamageSplit(startedEncounter(), session(), request, roll),
    ).toThrow("target ranks must equal effect rank");
    expect(roll).not.toHaveBeenCalled();

    expect(() =>
      executeCharacterDamageSplit(
        startedEncounter(3),
        session(3),
        {
          ...request,
          targetIds: ["target-1", "target-2", "target-3"],
          targetRanks: [1, 2, 2],
          targetCharacters: targetCharacters(3),
        },
        roll,
      ),
    ).toThrow("target count exceeds split capacity");
    expect(roll).not.toHaveBeenCalled();
  });
});

function powerAttackSplitRequest(
  overrides: Partial<ExecuteCharacterDamageSplitRequest> = {},
): ExecuteCharacterDamageSplitRequest {
  return {
    actorId: "actor",
    targetIds: ["target-1", "target-2"],
    targetRanks: [3, 4],
    powerId: "power-split-damage-1",
    effectId: "dano",
    powerAttackPenalty: 2,
    actorCharacter: character("actor", [splitDamagePower()]),
    targetCharacters: targetCharacters(),
    ...overrides,
  };
}

describe("Power Attack with character Split Damage", () => {
  it("applies Power Attack once to the Split rank budget and shares one attack roll", () => {
    const request = powerAttackSplitRequest({
      targetCharacters: {
        "target-1": character("target-1", [], { esquiva: 20 }),
        "target-2": character("target-2"),
      },
    });
    const before = structuredClone(request);
    const roll = vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(1);
    const result = executeCharacterDamageSplit(
      startedEncounter(),
      session(),
      request,
      roll,
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveDamageRank: 7,
      targetRanks: [3, 4],
      attacks: [
        { rank: 3, attackTotal: 21, outcome: "miss" },
        {
          rank: 4,
          attackTotal: 21,
          outcome: "hit",
          resistance: { difficultyClass: 19 },
        },
      ],
    });
    expect(result.encounter.participants.actor.powerAttackManeuver).toEqual({
      penalty: 2,
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(roll).toHaveBeenCalledTimes(2);
    expect(request).toEqual(before);
  });

  it("keeps the declaration when every Split target misses", () => {
    const roll = vi.fn().mockReturnValue(1);
    const result = executeCharacterDamageSplit(
      startedEncounter(),
      session(),
      powerAttackSplitRequest(),
      roll,
    );
    expect(
      result.summary.attacks.every((attack) => attack.outcome === "miss"),
    ).toBe(true);
    expect(result.encounter.participants.actor.powerAttackManeuver).toEqual({
      penalty: 2,
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("reuses an active posture and rejects changes without rolls or mutation", () => {
    const encounter = declarePowerAttackManeuver(
      startedEncounter(),
      "actor",
      2,
    );
    const state = session();
    const beforeEncounter = structuredClone(encounter);
    const beforeSession = structuredClone(state);
    const roll = vi.fn().mockReturnValue(19);
    const request = powerAttackSplitRequest({ powerAttackPenalty: undefined });
    const result = executeCharacterDamageSplit(encounter, state, request, roll);
    expect(result.summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveDamageRank: 7,
    });

    roll.mockClear();
    for (const penalty of [0, 1, 3]) {
      expect(() =>
        executeCharacterDamageSplit(
          encounter,
          state,
          { ...request, powerAttackPenalty: penalty },
          roll,
        ),
      ).toThrow("cannot be changed before the next turn");
    }
    expect(roll).not.toHaveBeenCalled();
    expect(encounter).toEqual(beforeEncounter);
    expect(state).toEqual(beforeSession);
  });

  it.each([
    { penalty: 3, rank: 5, attackBonus: 4, advantage: false },
    { penalty: 6, rank: 10, attackBonus: 10, advantage: true },
    { penalty: 2, rank: 1, attackBonus: 4, advantage: false },
    { penalty: 2, rank: 5, attackBonus: 1, advantage: false },
    { penalty: -1, rank: 5, attackBonus: 4, advantage: false },
    { penalty: 1.5, rank: 5, attackBonus: 4, advantage: false },
  ])(
    "rejects invalid Power Attack limit $penalty/$rank/$attackBonus before rolls",
    ({ penalty, rank, attackBonus, advantage }) => {
      const actor = character("actor", [splitDamagePower({ rank })]);
      actor.attributes = actor.attributes.map((attribute) => ({
        ...attribute,
        value: attribute.id === "DES" ? attackBonus : attribute.value,
      }));
      if (advantage)
        actor.advantages = [
          { id: "pa", advantageId: "ataque_poderoso", ranks: 1 },
        ];
      const encounter = startedEncounter();
      const state = session();
      const before = structuredClone({ encounter, state });
      const roll = vi.fn().mockReturnValue(19);
      expect(() =>
        executeCharacterDamageSplit(
          encounter,
          state,
          powerAttackSplitRequest({
            actorCharacter: actor,
            powerAttackPenalty: penalty,
            targetRanks: [1, 1],
          }),
          roll,
        ),
      ).toThrow(/Power Attack/);
      expect(roll).not.toHaveBeenCalled();
      expect({ encounter, state }).toEqual(before);
    },
  );

  it("allows the advantage cap and the minimum one-rank portions", () => {
    const actor = character("actor", [splitDamagePower()]);
    actor.advantages = [{ id: "pa", advantageId: "ataque_poderoso", ranks: 1 }];
    actor.attributes = actor.attributes.map((attribute) => ({
      ...attribute,
      value: attribute.id === "DES" ? 5 : attribute.value,
    }));
    const result = executeCharacterDamageSplit(
      startedEncounter(),
      session(),
      powerAttackSplitRequest({
        actorCharacter: actor,
        powerAttackPenalty: 5,
        targetRanks: [1, 9],
      }),
      () => 19,
    );
    expect(result.summary).toMatchObject({
      powerAttackPenalty: 5,
      effectiveDamageRank: 10,
      targetRanks: [1, 9],
    });

    const minimum = executeCharacterDamageSplit(
      startedEncounter(),
      session(),
      powerAttackSplitRequest({
        actorCharacter: character("actor", [splitDamagePower({ rank: 1 })]),
        powerAttackPenalty: 1,
        targetRanks: [1, 1],
      }),
      () => 19,
    );
    expect(minimum.summary).toMatchObject({
      effectiveDamageRank: 2,
      targetRanks: [1, 1],
    });
  });

  it("rejects allocations that spend the old total or duplicate the bonus", () => {
    const roll = vi.fn().mockReturnValue(19);
    for (const ranks of [
      [2, 3],
      [4, 5],
    ]) {
      expect(() =>
        executeCharacterDamageSplit(
          startedEncounter(),
          session(),
          powerAttackSplitRequest({ targetRanks: ranks }),
          roll,
        ),
      ).toThrow("target ranks must equal effect rank");
    }
    expect(roll).not.toHaveBeenCalled();
  });

  it("uses participant user ownership rather than its stable identifier", () => {
    const encounter = startedEncounter();
    encounter.participants.actor.userId = "actor-owner";
    const actor = character("actor", [splitDamagePower()]);
    actor.userId = "actor-owner";
    const request = powerAttackSplitRequest({ actorCharacter: actor });
    const result = executeCharacterDamageSplit(
      encounter,
      session(),
      request,
      () => 19,
    );
    expect(result.encounter.participants.actor.powerAttackManeuver).toEqual({
      penalty: 2,
    });
    const roll = vi.fn();
    expect(() =>
      executeCharacterDamageSplit(
        encounter,
        session(),
        {
          ...request,
          actorCharacter: { ...actor, userId: "not-the-owner" },
        },
        roll,
      ),
    ).toThrow("not linked");
    expect(roll).not.toHaveBeenCalled();
  });

  it.each([undefined, 0])(
    "preserves the legacy Split budget with penalty %s",
    (penalty) => {
      const roll = vi.fn().mockReturnValue(19);
      const result = executeCharacterDamageSplit(
        startedEncounter(),
        session(),
        powerAttackSplitRequest({
          powerAttackPenalty: penalty,
          targetRanks: [2, 3],
        }),
        roll,
      );
      expect(result.summary).toMatchObject({
        powerAttackPenalty: 0,
        effectiveDamageRank: 5,
        targetRanks: [2, 3],
      });
      expect(
        result.summary.attacks.map((attack) => attack.attackTotal),
      ).toEqual([23, 23]);
      expect(
        result.encounter.participants.actor.powerAttackManeuver,
      ).toBeUndefined();
      expect(roll).toHaveBeenCalledTimes(3);
    },
  );

  it("session attack modifiers change the shared Split check", () => {
    const state = withWeakenedAttackAbility(session(), "DES", 3);
    const targetCharacters = {
      "target-1": character("target-1", [], { esquiva: 30 }),
      "target-2": character("target-2", [], { esquiva: 30 }),
    };
    const roll = vi.fn().mockReturnValue(10);

    const result = executeCharacterDamageSplit(
      startedEncounter(),
      state,
      powerAttackSplitRequest({
        powerAttackPenalty: 0,
        targetRanks: [2, 3],
        targetCharacters,
      }),
      roll,
    );

    expect(result.summary.attacks.map((attack) => attack.attackTotal)).toEqual([
      12, 12,
    ]);
    expect(result.session.participants.actor?.weakenedTraits).toEqual([
      expect.objectContaining({ traitId: "DES", points: 3, maximum: 5 }),
    ]);
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it("rejects Power Attack above the weakened shared-check bonus before rolling", () => {
    const actor = character("actor", [splitDamagePower()]);
    actor.attributes = actor.attributes.map((attribute) => ({
      ...attribute,
      value: attribute.id === "DES" ? 1 : attribute.value,
    }));
    const state = withWeakenedAttackAbility(session(), "DES", 3);
    const encounter = startedEncounter();
    const before = structuredClone({ encounter, state });
    const roll = vi.fn().mockReturnValue(10);

    expect(() =>
      executeCharacterDamageSplit(
        encounter,
        state,
        powerAttackSplitRequest({
          actorCharacter: actor,
          powerAttackPenalty: 1,
          targetRanks: [3, 3],
        }),
        roll,
      ),
    ).toThrow(/Power Attack tradeoff exceeds the available limit/i);
    expect(roll).not.toHaveBeenCalled();
    expect({ encounter, state }).toEqual(before);
  });

  it("consumes Aid once in the shared Split attack context", () => {
    const state = withAid(session(), "target-1");
    const targetCharacters = {
      "target-1": character("target-1", [], { esquiva: 30 }),
      "target-2": character("target-2", [], { esquiva: 30 }),
    };
    const roll = vi.fn().mockReturnValue(10);

    const result = executeCharacterDamageSplit(
      startedEncounter(),
      state,
      powerAttackSplitRequest({
        powerAttackPenalty: 1,
        targetRanks: [3, 3],
        targetCharacters,
      }),
      roll,
    );

    expect(result.summary.attacks.map((attack) => attack.attackTotal)).toEqual([
      15, 15,
    ]);
    expect(result.session.participants.actor?.temporaryModifiers).toEqual([]);
    expect(result.engine.events).toContainEqual({
      type: "remove-temporary-modifier",
      participantId: "actor",
      modifierId: "aid:target-1",
    });
    expect(roll).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["nonstandard source", "hero-point"],
    ["absent source", undefined],
  ] as const)(
    "includes and consumes applicable temporary attack modifiers with %s",
    (_label, source) => {
      const applicable: TemporaryModifier = {
        id: "temporary:attack:first-target",
        participantId: "actor",
        label: "Bônus temporário",
        value: 2,
        appliesTo: ["ataque"],
        appliesToDescriptors: ["target-1"],
        consumption: "next-applicable-check",
        ...(source === undefined ? {} : { source }),
      };
      const unrelated: TemporaryModifier = {
        id: "temporary:defense",
        participantId: "actor",
        label: "Defesa temporária",
        value: 3,
        appliesTo: ["defesa"],
        consumption: "next-applicable-check",
        source: "scene-effect",
      };
      const otherTarget: TemporaryModifier = {
        id: "temporary:attack:second-target",
        participantId: "actor",
        label: "Bônus contra outro alvo",
        value: 4,
        appliesTo: ["ataque"],
        appliesToDescriptors: ["target-2"],
        consumption: "next-applicable-check",
        source: "scene-effect",
      };
      let state = session();
      for (const modifier of [applicable, unrelated, otherTarget]) {
        state = withTemporaryModifier(state, modifier);
      }
      const roll = vi.fn().mockReturnValue(10);

      const result = executeCharacterDamageSplit(
        startedEncounter(),
        state,
        powerAttackSplitRequest({
          powerAttackPenalty: 0,
          targetRanks: [2, 3],
          targetCharacters: {
            "target-1": character("target-1", [], { esquiva: 30 }),
            "target-2": character("target-2", [], { esquiva: 30 }),
          },
        }),
        roll,
      );

      expect(result.summary).toMatchObject({
        powerAttackPenalty: 0,
        effectiveDamageRank: 5,
        targetRanks: [2, 3],
      });
      expect(
        result.summary.attacks.map((attack) => attack.attackTotal),
      ).toEqual([16, 16]);
      expect(result.session.participants.actor?.temporaryModifiers).toEqual([
        unrelated,
        otherTarget,
      ]);
      expect(result.engine.events).toContainEqual({
        type: "remove-temporary-modifier",
        participantId: "actor",
        modifierId: applicable.id,
      });
      expect(result.engine.events).not.toContainEqual({
        type: "remove-temporary-modifier",
        participantId: "actor",
        modifierId: unrelated.id,
      });
      expect(result.engine.events).not.toContainEqual({
        type: "remove-temporary-modifier",
        participantId: "actor",
        modifierId: otherTarget.id,
      });
      expect(roll).toHaveBeenCalledTimes(1);
    },
  );

  it("counts a temporary attack modifier when enforcing the Power Attack limit", () => {
    const actor = character("actor", [splitDamagePower()]);
    actor.attributes = actor.attributes.map((attribute) => ({
      ...attribute,
      value: attribute.id === "DES" ? 1 : attribute.value,
    }));
    const request = powerAttackSplitRequest({
      actorCharacter: actor,
      powerAttackPenalty: 2,
      targetRanks: [3, 4],
      targetCharacters: {
        "target-1": character("target-1", [], { esquiva: 30 }),
        "target-2": character("target-2", [], { esquiva: 30 }),
      },
    });
    const rejectedRoll = vi.fn();
    expect(() =>
      executeCharacterDamageSplit(
        startedEncounter(),
        session(),
        request,
        rejectedRoll,
      ),
    ).toThrow(/Power Attack tradeoff exceeds the available limit/i);
    expect(rejectedRoll).not.toHaveBeenCalled();

    const state = withTemporaryModifier(session(), {
      id: "temporary:attack:power-attack-limit",
      participantId: "actor",
      label: "Bônus temporário",
      value: 2,
      appliesTo: ["ataque"],
      appliesToDescriptors: ["target-1"],
      consumption: "next-applicable-check",
      source: "hero-point",
    });
    const roll = vi.fn().mockReturnValue(10);

    const result = executeCharacterDamageSplit(
      startedEncounter(),
      state,
      request,
      roll,
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveDamageRank: 7,
      targetRanks: [3, 4],
    });
    expect(result.summary.attacks.map((attack) => attack.attackTotal)).toEqual([
      11, 11,
    ]);
    expect(result.session.participants.actor?.temporaryModifiers).toEqual([]);
    expect(result.engine.events).toContainEqual({
      type: "remove-temporary-modifier",
      participantId: "actor",
      modifierId: "temporary:attack:power-attack-limit",
    });
    expect(roll).toHaveBeenCalledTimes(1);
  });
});

it("uses Improved Critical from the linked character sheet on both Split hits", () => {
  const actor = character("actor", [splitDamagePower()]);
  actor.advantages = [{
    id: "critical", advantageId: "critico_aprimorado", ranks: 1,
    improvedCriticalAttack: { powerId: "power-split-damage-1", effectId: "dano" },
  }];
  const result = executeCharacterDamageSplit(startedEncounter(), session(), {
    actorId: "actor", targetIds: ["target-1", "target-2"], targetRanks: [2, 3],
    powerId: "power-split-damage-1", effectId: "dano", actorCharacter: actor,
    targetCharacters: targetCharacters(),
  }, () => 19);
  expect(result.summary.attacks.map(({ criticalHit }) => criticalHit)).toEqual([true,true]);
});
