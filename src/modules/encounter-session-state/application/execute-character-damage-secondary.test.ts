import type { CharacterDocument } from "@/lib/types/character";
import { describe, expect, it, vi } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { advanceEncounterTurn } from "@/modules/encounter-session-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import {
  executeCharacterDamageSecondary,
  listCharacterDamageSecondaryOptions,
} from "./execute-character-damage-secondary";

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
  id: "secondary-damage-1",
  modifierId: "efeito-secundario",
  modifier: {
    id: "efeito-secundario",
    name: "Efeito Secundário",
    type: "extra" as const,
    costPerRank: 1,
    description: "Repete o efeito na rodada seguinte.",
  },
};

function secondaryDamagePower(overrides: Partial<Power> = {}): Power {
  return {
    id: "power-secondary-damage-1",
    name: "Rajada persistente",
    rank: 5,
    descriptors: [],
    modifiers: [secondaryModifier],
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

function character(id: string, powers: Power[] = []): CharacterDocument {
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
    ["actor", 30],
    ["target", 20],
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

describe("character Secondary Damage encounter integration", () => {
  it("lists only supported Secondary Damage variants", () => {
    expect(
      listCharacterDamageSecondaryOptions({
        powers: [
          secondaryDamagePower(),
          secondaryDamagePower({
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
        powerId: "power-secondary-damage-1",
        effectId: "dano",
        label: "Rajada persistente",
        rank: 5,
        range: "ranged",
      },
    ]);
  });

  it("schedules the second occurrence after an initial hit", () => {
    const actor = character("actor", [secondaryDamagePower()]);
    const target = character("target");
    const actorBefore = structuredClone(actor);
    const targetBefore = structuredClone(target);
    const roll = vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(1);

    const result = executeCharacterDamageSecondary(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "power-secondary-damage-1",
        effectId: "dano",
        actorCharacter: actor,
        targetCharacter: target,
      },
      roll,
    );

    expect(result.summary).toMatchObject({
      mode: "secondary",
      actorId: "actor",
      targetId: "target",
      outcome: "hit",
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
    const initial = executeCharacterDamageSecondary(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "power-secondary-damage-1",
        effectId: "dano",
        actorCharacter: character("actor", [secondaryDamagePower()]),
        targetCharacter: character("target"),
      },
      vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(1),
    );
    const beforeDue =
      initial.session.participants.target?.temporaryModifiers.filter(
        (modifier) => modifier.source === "damage-resistance",
      ).length ?? 0;
    const secondaryRoll = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(20);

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
      { rollSecondaryDamageResistance: secondaryRoll },
    );

    expect(due.secondaryDamageResistances).toHaveLength(1);
    expect(due.secondaryEffectSchedule.pending).toEqual([]);
    const afterDue =
      due.session.participants.target?.temporaryModifiers.filter(
        (modifier) => modifier.source === "damage-resistance",
      ).length ?? 0;
    expect(afterDue).toBeGreaterThan(beforeDue);
    expect(due.encounter.actionsByParticipant.actor.standard).toBe(1);
    // The effect has no new attack roll. The second die is the immediate
    // Fortitude check because the secondary resistance failure made the target Dying.
    expect(due.secondaryDamageResistances[0].moribundFortitude?.status).toBe("stabilized");
    expect(secondaryRoll).toHaveBeenCalledTimes(2);
  });

  it("does not roll immediate Fortitude for Diehard while preserving the new Dying condition", () => {
    const target = character("target");
    target.advantages = [{ id: "diehard", advantageId: "duro_de_matar", ranks: 1 }];
    const incapacitated = applySessionEvent(session(), {
      type: "apply-condition",
      condition: {
        id: "fatigue-incapacity", conditionId: "incapacitado", label: "Incapacitado",
        participantId: "target", source: "extra-effort-fatigue", components: ["condition"],
      },
    }).state;
    const dice = vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(1).mockReturnValue(20);
    const result = executeCharacterDamageSecondary(startedEncounter(), incapacitated, {
      actorId: "actor", targetId: "target", powerId: "power-secondary-damage-1", effectId: "dano",
      actorCharacter: character("actor", [secondaryDamagePower()]), targetCharacter: target,
    }, dice);
    expect(dice).toHaveBeenCalledTimes(2);
    expect(result.session.participants.target.conditions).toEqual([
      expect.objectContaining({ id: "fatigue-incapacity" }),
      expect.objectContaining({ conditionId: "moribundo", source: "damage-resistance" }),
    ]);
  });

  it("does not schedule a second occurrence after an initial miss", () => {
    const result = executeCharacterDamageSecondary(
      startedEncounter(),
      session(),
      {
        actorId: "actor",
        targetId: "target",
        powerId: "power-secondary-damage-1",
        effectId: "dano",
        actorCharacter: character("actor", [secondaryDamagePower()]),
        targetCharacter: character("target"),
      },
      vi.fn().mockReturnValue(1),
    );

    expect(result.summary.outcome).toBe("miss");
    expect(result.summary.secondaryEffect).toBeUndefined();
    expect(result.encounter.secondaryEffectSchedule).toBeUndefined();
    expect(result.session.participants.target?.temporaryModifiers).toEqual([]);
  });
});
