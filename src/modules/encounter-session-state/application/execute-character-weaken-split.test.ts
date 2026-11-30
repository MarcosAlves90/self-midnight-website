import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterWeakenSplit,
  listCharacterWeakenSplitOptions,
} from "./execute-character-weaken-split";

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
  id: "split-weaken-1",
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

function splitWeakenPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "power-split-weaken-1",
    name: "Dreno dividido",
    rank: 5,
    descriptors: [],
    modifiers: [splitModifier],
    effects: [
      {
        id: "enfraquecer",
        name: "Enfraquecer",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "perto",
        duration: "instantaneo",
      },
    ],
    effectOptions: {
      enfraquecer: {
        enfraquecerResistencia: "fortitude",
        enfraquecerAlvo: "forca",
      },
    },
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

function session(targetCount = 2, absentTargetOneFortitude = false) {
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
      ...(absentTargetOneFortitude && id === "target-1"
        ? { absentAbilities: ["VIG"] as const }
        : {}),
    }).state;
  }
  return state;
}

function targetCharacters(targetCount = 2) {
  return Object.fromEntries(
    ["target-1", "target-2", "target-3"]
      .slice(0, targetCount)
      .map((id) => [id, character(id)]),
  );
}

function request<T extends Record<string, unknown> = {}>(overrides?: T) {
  return {
    actorId: "actor",
    targetIds: ["target-1", "target-2"],
    targetRanks: [3, 4],
    powerId: "power-split-weaken-1",
    effectId: "enfraquecer",
    actorCharacter: character("actor", [splitWeakenPower()]),
    targetCharacters: targetCharacters(),
    ...overrides,
  };
}

function withWeakenedAttackAbility(
  state: ReturnType<typeof createSessionState>,
  points = 3,
) {
  return applySessionEvent(state, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "weakened:LUT",
      participantId: "actor",
      traitId: "LUT",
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

describe("character Split Weaken encounter integration", () => {
  it("lists only supported Split Weaken variants", () => {
    expect(
      listCharacterWeakenSplitOptions({
        powers: [
          splitWeakenPower(),
          splitWeakenPower({
            id: "power-split-multiattack-weaken-1",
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
        powerId: "power-split-weaken-1",
        effectId: "enfraquecer",
        label: "Dreno dividido",
        rank: 5,
        splitRank: 1,
        maxTargets: 2,
        range: "close",
        targetTrait: "forca",
        resistance: "fortitude",
      },
    ]);
  });

  it("resolves allocated ranks independently and spends one action", () => {
    const actor = character("actor", [splitWeakenPower()]);
    const targetOne = character("target-1");
    const targetTwo = character("target-2", [], { aparar: 20 });
    const actorBefore = structuredClone(actor);
    const targetOneBefore = structuredClone(targetOne);
    const targetTwoBefore = structuredClone(targetTwo);
    const roll = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(1);

    const result = executeCharacterWeakenSplit(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetIds: ["target-1", "target-2"],
        targetRanks: [2, 3],
        powerId: "power-split-weaken-1",
        effectId: "enfraquecer",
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
          defenseClass: 15,
          resistance: {
            save: "fortitude",
            outcome: "failed",
            difficultyClass: 12,
          },
          lostPoints: 2,
        },
        { targetId: "target-2", rank: 3, outcome: "miss", lostPoints: 0 },
      ],
    });
    expect(result.session.participants["target-1"]?.weakenedTraits).toEqual([
      expect.objectContaining({ traitId: "forca", points: 2, maximum: 2 }),
    ]);
    expect(
      result.session.participants["target-2"]?.weakenedTraits ?? [],
    ).toEqual([]);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(actor).toEqual(actorBefore);
    expect(targetOne).toEqual(targetOneBefore);
    expect(targetTwo).toEqual(targetTwoBefore);
    expect(roll).toHaveBeenCalledTimes(2);
  });

  it("applies one Power Attack budget before splitting Weaken rank", () => {
    const state = withAid(withWeakenedAttackAbility(session()), "target-1");
    const roll = vi
      .fn()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(1);
    const result = executeCharacterWeakenSplit(
      startedEncounter(),
      state,
      request({ powerAttackPenalty: 2 }),
      roll,
    );

    expect(result.summary).toMatchObject({
      powerAttackPenalty: 2,
      effectiveWeakenRank: 7,
      targetRanks: [3, 4],
      attacks: [
        {
          targetId: "target-1",
          rank: 3,
          attackTotal: 23,
          resistance: { difficultyClass: 13 },
        },
        {
          targetId: "target-2",
          rank: 4,
          attackTotal: 23,
          resistance: { difficultyClass: 14 },
        },
      ],
    });
    expect(result.session.participants.actor?.temporaryModifiers).toEqual([]);
    expect(result.encounter.participants.actor?.powerAttackManeuver).toEqual({
      penalty: 2,
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(roll).toHaveBeenCalledTimes(3);
  });

  it("caps each Split defense Weaken loss independently by purchased ranks", () => {
    const power = splitWeakenPower({
      effectOptions: {
        enfraquecer: {
          enfraquecerResistencia: "fortitude",
          enfraquecerAlvo: "esquiva",
        },
      },
    });
    const actor = character("actor", [power]);
    const targetOne = character("target-1");
    const targetTwo = character("target-2");
    targetOne.defenses!.esquiva = 1;
    targetTwo.defenses!.esquiva = 3;
    const roll = vi
      .fn()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(1);

    const result = executeCharacterWeakenSplit(
      startedEncounter(),
      session(),
      request({
        actorCharacter: actor,
        targetRanks: [2, 3],
        targetCharacters: { "target-1": targetOne, "target-2": targetTwo },
      }),
      roll,
    );

    expect(result.summary.attacks).toMatchObject([
      {
        targetId: "target-1",
        rank: 2,
        outcome: "hit",
        lostPoints: 1,
        target: { traitId: "esquiva", weakenedPoints: 1 },
      },
      {
        targetId: "target-2",
        rank: 3,
        outcome: "hit",
        lostPoints: 3,
        target: { traitId: "esquiva", weakenedPoints: 3 },
      },
    ]);
    expect(result.session.participants["target-1"]?.weakenedTraits).toEqual([
      expect.objectContaining({ traitId: "esquiva", points: 1, maximum: 2 }),
    ]);
    expect(result.session.participants["target-2"]?.weakenedTraits).toEqual([
      expect.objectContaining({ traitId: "esquiva", points: 3, maximum: 3 }),
    ]);
    expect(roll).toHaveBeenCalledTimes(3);
  });

  it("rejects an unavailable Split Power Attack bonus before rolling or mutating", () => {
    const actor = character("actor", [splitWeakenPower()]);
    actor.advantages = [
      { id: "power-attack", advantageId: "ataque_poderoso", ranks: 1 },
    ];
    const encounter = startedEncounter();
    const state = withWeakenedAttackAbility(session());
    const before = structuredClone({ encounter, state });
    const roll = vi.fn();

    expect(() =>
      executeCharacterWeakenSplit(
        encounter,
        state,
        request({
          actorCharacter: actor,
          powerAttackPenalty: 4,
          targetRanks: [2, 3],
        }),
        roll,
      ),
    ).toThrow(/Power Attack tradeoff exceeds the available limit/i);
    expect(roll).not.toHaveBeenCalled();
    expect({ encounter, state }).toEqual(before);
  });

  it("rejects a Split allocation that does not total R+N before rolling", () => {
    const roll = vi.fn();
    expect(() =>
      executeCharacterWeakenSplit(
        startedEncounter(),
        session(),
        request({ powerAttackPenalty: 2, targetRanks: [3, 3] }),
        roll,
      ),
    ).toThrow(/after Power Attack/i);
    expect(roll).not.toHaveBeenCalled();
  });

  it("preserves automatic failure and continues with the next allocated parcel", () => {
    const roll = vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1);

    const result = executeCharacterWeakenSplit(
      startedEncounter(),
      session(2, true),
      {
        actorId: "actor",
        targetIds: ["target-1", "target-2"],
        targetRanks: [2, 3],
        powerId: "power-split-weaken-1",
        effectId: "enfraquecer",
        actorCharacter: character("actor", [splitWeakenPower()]),
        targetCharacters: targetCharacters(),
      },
      roll,
    );

    expect(result.summary.attacks[0]).toMatchObject({
      targetId: "target-1",
      rank: 2,
      outcome: "automatic-failure",
      lostPoints: 0,
      automaticFailure: { absentAbilities: ["VIG"] },
    });
    expect(result.summary.attacks[1]).toMatchObject({
      targetId: "target-2",
      rank: 3,
      outcome: "hit",
      lostPoints: 3,
    });
    expect(roll).toHaveBeenCalledTimes(2);
  });

  it("rejects invalid allocation and capacity before rolling", () => {
    const roll = vi.fn().mockReturnValue(20);
    const request = {
      actorId: "actor",
      targetIds: ["target-1", "target-2"],
      targetRanks: [1, 1],
      powerId: "power-split-weaken-1",
      effectId: "enfraquecer",
      actorCharacter: character("actor", [splitWeakenPower()]),
      targetCharacters: targetCharacters(),
    };

    expect(() =>
      executeCharacterWeakenSplit(startedEncounter(), session(), request, roll),
    ).toThrow("target ranks must equal effect rank");
    expect(roll).not.toHaveBeenCalled();

    expect(() =>
      executeCharacterWeakenSplit(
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

  it("caps each Split target by its remaining purchased defense ranks", () => {
    const power = splitWeakenPower({
      effectOptions: {
        enfraquecer: {
          enfraquecerResistencia: "fortitude",
          enfraquecerAlvo: "esquiva",
        },
      },
    });
    const actor = character("actor", [power]);
    const targetOne = character("target-1", [], { esquiva: 4 });
    const targetTwo = character("target-2", [], { esquiva: 3 });
    const state = applySessionEvent(session(), {
      type: "apply-weakened-trait",
      weakenedTrait: {
        id: "prior-source-esquiva",
        participantId: "target-1",
        traitId: "esquiva",
        points: 3,
        maximum: 5,
        source: "power:prior:effect:enfraquecer",
      },
    }).state;
    const roll = vi
      .fn()
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(1)
      .mockReturnValueOnce(1);

    const result = executeCharacterWeakenSplit(
      startedEncounter(),
      state,
      request({
        actorCharacter: actor,
        targetRanks: [2, 3],
        targetCharacters: { "target-1": targetOne, "target-2": targetTwo },
      }),
      roll,
    );

    expect(result.summary.attacks).toMatchObject([
      { targetId: "target-1", rank: 2, lostPoints: 1 },
      { targetId: "target-2", rank: 3, lostPoints: 3 },
    ]);
    expect(
      result.session.participants["target-1"]?.weakenedTraits?.reduce(
        (total, trait) => total + trait.points,
        0,
      ),
    ).toBe(4);
    expect(
      result.session.participants["target-2"]?.weakenedTraits?.reduce(
        (total, trait) => total + trait.points,
        0,
      ),
    ).toBe(3);
    expect(roll).toHaveBeenCalledTimes(3);
  });
});

it("charges one standard action for two Weaken targets and preserves losses after ending", async () => {
  const base = splitWeakenPower();
  const power = splitWeakenPower({ modifiers: [...base.modifiers, {
    id: "concentration", modifierId: "concentracao-enfraquecer",
    modifier: { id: "concentracao-enfraquecer", name: "Concentração", type: "extra", costPerRank: 1,
      appliesTo: ["enfraquecer"], description: "" },
  }] });
  const targets = { "target-1": character("target-1"), "target-2": character("target-2") };
  const initial = executeCharacterWeakenSplit(startedEncounter(), session(), request({
    targetRanks: [2, 3], actorCharacter: character("actor", [power]),
    targetCharacters: targets, maintenanceOccurrenceId: "version:9",
  }), vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(20).mockReturnValueOnce(7));
  expect(initial.summary.attacks.map(({ resistance }) => resistance?.outcome)).toEqual(["resisted", "failed"]);
  const { getConcentrationWeakenCommandId } =
    await import("@/modules/power-uses/domain/concentration-weaken-ledger");
  const { manageWeakenConcentration } = await import("./manage-weaken-concentration");
  const records = initial.encounter.concentrationWeakens ?? [];
  expect(records.map(({ request }) => request.confirmedHitRank)).toEqual([2, 3]);
  expect(new Set(records.map(getConcentrationWeakenCommandId)).size).toBe(1);
  const { duplicateEncounterDocument } = await import("@/services/repository/encounter-repo");
  const clone = duplicateEncounterDocument({
    id: initial.encounter.id, title: "Dreno", status: "active", adminId: "gm",
    participantUserIds: ["actor", "target-1", "target-2"], version: 3,
    state: initial.encounter, session: initial.session, createdAt: new Date(0), updatedAt: new Date(0),
  }, "copied-scene", { title: "Cópia" });
  const copied = clone.state.concentrationWeakens ?? [];
  expect(copied).toHaveLength(records.length);
  expect(new Set(copied.map(getConcentrationWeakenCommandId)).size).toBe(1);
  expect(getConcentrationWeakenCommandId(copied[0]!)).not.toBe(getConcentrationWeakenCommandId(records[0]!));

  let state = initial.encounter;
  for (let step = 0; step < 3; step++) state = applyEncounterEvent(state, { type: "advance-turn" }).state;
  const roller = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(20);
  const input = {
    state, session: initial.session, userId: "actor", adminId: "gm", isAdministrator: false,
    event: { type: "manage-weaken-concentration" as const, participantId: "actor",
      concentrationId: getConcentrationWeakenCommandId(records[0]!), mode: "maintain" as const, turnKey: "2:actor" },
    roller,
    loadTargetCharacter: async (id: string) => targets[id as keyof typeof targets],
  };
  const maintained = await manageWeakenConcentration(input);
  expect(roller).toHaveBeenCalledTimes(2);
  expect(maintained.state.actionsByParticipant.actor.standard).toBe(0);
  expect(maintained.state.concentrationWeakens?.map(({ nextMaintenanceRound }) => nextMaintenanceRound)).toEqual([3, 3]);
  expect(maintained.session.participants["target-1"].weakenedTraits).toHaveLength(1);
  await expect(manageWeakenConcentration({ ...input, ...maintained })).resolves.toMatchObject(maintained);
  expect(roller).toHaveBeenCalledTimes(2);
  const ended = await manageWeakenConcentration({ ...input, ...maintained, event: { ...input.event, mode: "end" } });
  expect(ended.state.concentrationWeakens ?? []).toEqual([]);
  expect(ended.session).toBe(maintained.session);
});
