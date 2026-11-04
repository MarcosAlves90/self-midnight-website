import type { CharacterDocument } from "@/lib/types/character";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { advanceEncounterTurn } from "@/modules/encounter-session-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import { describe, expect, it, vi } from "vitest";
import {
  executeCharacterAfflictionSecondary,
  listCharacterAfflictionSecondaryOptions,
} from "./execute-character-affliction-secondary";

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

const secondaryModifier = {
  id: "secondary-affliction-1",
  modifierId: "efeito-secundario",
  modifier: {
    id: "efeito-secundario",
    name: "Efeito Secundário",
    type: "extra" as const,
    costPerRank: 1,
    description: "Repete o efeito na rodada seguinte.",
  },
};

function secondaryAfflictionPower(overrides: Partial<Power> = {}): Power {
  return {
    id: "power-secondary-affliction-1",
    name: "Pulso persistente",
    rank: 5,
    descriptors: ["mental"],
    modifiers: [secondaryModifier],
    effects: [
      {
        id: "aflicao",
        name: "Aflição",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "distancia",
        duration: "instantaneo",
      },
    ],
    effectOptions: {
      aflicao: {
        aflicaoResistencia: "vontade",
        aflicaoGrau1: "tonto",
        aflicaoGrau2: "atordoado",
        aflicaoGrau3: "incapacitado",
      },
    },
    ...overrides,
  };
}

function character(
  id: string,
  powers: Power[] = [secondaryAfflictionPower()],
): CharacterDocument {
  return {
    id: "char-" + id,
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
    ["actor", 30],
    ["target", 20],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: { id, label: id, initiative, characterId: "char-" + id },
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
    powerId: "power-secondary-affliction-1",
    effectId: "aflicao",
    conditionInstanceIdPrefix: "encounter:secondary-affliction",
    actorCharacter: character("actor"),
    targetCharacter: character("target"),
  };
}

describe("character Secondary Affliction encounter integration", () => {
  it("lists only supported Secondary Affliction variants", () => {
    expect(
      listCharacterAfflictionSecondaryOptions({
        powers: [
          secondaryAfflictionPower(),
          secondaryAfflictionPower({
            id: "power-secondary-area-1",
            modifiers: [
              secondaryModifier,
              {
                ...secondaryModifier,
                id: "area-1",
                modifierId: "area",
              },
            ],
          }),
        ],
      }),
    ).toEqual([
      {
        powerId: "power-secondary-affliction-1",
        effectId: "aflicao",
        label: "Pulso persistente",
        rank: 5,
        range: "ranged",
        resistance: "vontade",
      },
    ]);
  });

  it("schedules the second occurrence after an initial hit", () => {
    const actor = character("actor");
    const target = character("target");
    const actorBefore = structuredClone(actor);
    const targetBefore = structuredClone(target);
    const roll = vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(10);

    const result = executeCharacterAfflictionSecondary(
      startedEncounter(),
      session(),
      request(),
      roll,
    );

    expect(result.summary).toMatchObject({
      mode: "secondary",
      actorId: "actor",
      targetId: "target",
      outcome: "hit",
      appliedStage: expect.any(Number),
      secondaryEffect: {
        dueTurnKey: "2:actor",
      },
    });
    expect(result.encounter.secondaryEffectSchedule?.pending).toHaveLength(1);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(actor).toEqual(actorBefore);
    expect(target).toEqual(targetBefore);
    expect(roll).toHaveBeenCalledTimes(2);
  });

  it("resolves the due occurrence without another attack or action", () => {
    const initial = executeCharacterAfflictionSecondary(
      startedEncounter(),
      session(),
      request(),
      vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(10),
    );
    const secondaryRoll = vi.fn().mockReturnValue(5);

    const firstAdvance = advanceEncounterTurn(
      initial.encounter,
      initial.session,
    );
    const secondAdvance = advanceEncounterTurn(
      firstAdvance.encounter,
      firstAdvance.session,
    );
    const due = advanceEncounterTurn(
      secondAdvance.encounter,
      secondAdvance.session,
      { rollSecondaryAffliction: secondaryRoll },
    );

    expect(due.secondaryAfflictionResistances).toHaveLength(1);
    expect(due.secondaryEffectSchedule.pending).toEqual([]);
    expect(
      due.session.participants.target?.conditions.some(
        (condition) => condition.conditionId === "atordoado",
      ),
    ).toBe(true);
    expect(due.encounter.actionsByParticipant.actor.standard).toBe(1);
    expect(secondaryRoll).toHaveBeenCalledTimes(1);
  });

  it("does not schedule a second occurrence after an initial miss", () => {
    const result = executeCharacterAfflictionSecondary(
      startedEncounter(),
      session(),
      request(),
      vi.fn().mockReturnValue(1),
    );

    expect(result.summary.outcome).toBe("miss");
    expect(result.summary.secondaryEffect).toBeUndefined();
    expect(result.encounter.secondaryEffectSchedule?.pending ?? []).toEqual(
      [],
    );
    expect(result.session.participants.target?.conditions).toEqual([]);
  });
});
