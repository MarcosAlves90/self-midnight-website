import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import { executeInanimateObjectDamageAttack } from "./execute-inanimate-object-damage-attack";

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

function damagePower(overrides: Partial<Power> = {}): Power {
  return {
    id: "blast",
    name: "Rajada",
    rank: 5,
    descriptors: [],
    modifiers: [],
    effects: [
      {
        id: "dano",
        name: "Dano",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "perto",
        duration: "instantaneo",
      },
    ],
    ...overrides,
  };
}

function character(
  id: string,
  power = damagePower(),
  advantages: CharacterDocument["advantages"] = [],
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
    advantages,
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

function startedEncounter(held = false, worn = false) {
  let state = createEncounterState("encounter");
  for (const participant of [
    { id: "actor", label: "actor", initiative: 20, characterId: "char-actor" },
    ...(held
      ? [
          {
            id: "holder",
            label: "holder",
            initiative: 10,
            characterId: "char-holder",
          },
        ]
      : []),
    {
      id: "object-1",
      label: "object-1",
      initiative: 5,
      kind: "object" as const,
      ...(held ? { heldByParticipantId: "holder" } : {}),
      ...(worn ? { objectAttachment: "worn" as const } : {}),
    },
  ]) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant,
    }).state;
  }
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function session(held = false) {
  let state = createSessionState();
  for (const id of ["actor", ...(held ? ["holder"] : [])]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return applySessionEvent(state, {
    type: "register-participant",
    participantId: "object-1",
    kind: "object",
    objectProfile: {
      material: "stone",
      baseToughness: 5,
      thicknessRankAdjustment: 0,
    },
  }).state;
}

function request(
  held: boolean,
  objectAttackMode: "finishing-routine" | "finishing-normal" | "smash",
  intent: "damage" | "bend-break-destroy" = "damage",
  actorCharacter = character("actor"),
) {
  return {
    actorId: "actor",
    targetId: "object-1",
    powerId: "blast",
    effectId: "dano",
    objectAttackMode,
    intent,
    actorCharacter,
    ...(held ? { holderCharacter: character("holder") } : {}),
  };
}

describe("inanimate object Damage encounter integration", () => {
  it("resolves routine Finishing Attack without rolling the attack and consumes the action", () => {
    const roll = vi.fn().mockReturnValue(20);
    const result = executeInanimateObjectDamageAttack(
      startedEncounter(),
      session(),
      request(false, "finishing-routine"),
      roll,
    );

    expect(roll).toHaveBeenCalledTimes(1); // Toughness only; routine attack uses 10.
    expect(result.summary).toMatchObject({
      outcome: "hit",
      criticalHit: false,
      object: {
        attackMode: "finishing-routine",
        attackPenalty: 0,
        effectiveToughness: 5,
      },
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("treats a normal Finishing hit as a critical and adds +5 to the resistance DC", () => {
    const roll = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(20);
    const result = executeInanimateObjectDamageAttack(
      startedEncounter(),
      session(),
      request(false, "finishing-normal"),
      roll,
    );

    expect(result.summary).toMatchObject({
      outcome: "hit",
      criticalHit: true,
      resistance: { outcome: "resisted", difficultyClass: 25 },
    });
    expect(roll).toHaveBeenCalledTimes(2);
  });

  it("uses the holder defense for Smash and applies the -5 held-object penalty", () => {
    const roll = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(20);
    const result = executeInanimateObjectDamageAttack(
      startedEncounter(true),
      session(true),
      request(true, "smash"),
      roll,
    );

    expect(result.summary).toMatchObject({
      outcome: "hit",
      defenseClass: 15,
      object: {
        attackMode: "smash",
        holderParticipantId: "holder",
        holderDefenseClass: 15,
        attackPenalty: -5,
      },
    });
    expect(
      result.engine.attack.execution.resolution.check.request.modifiers,
    ).toEqual(expect.arrayContaining([{ label: "Smash", value: -5 }]));
  });

  it("uses a worn object's bearer defense with no held penalty and consumes the standard action on a miss", () => {
    const roll = vi.fn().mockReturnValueOnce(9);
    const result = executeInanimateObjectDamageAttack(
      startedEncounter(true, true),
      session(true),
      request(true, "smash"),
      roll,
    );

    expect(result.summary).toMatchObject({
      outcome: "miss",
      defenseClass: 15,
      object: { holderParticipantId: "holder", attackPenalty: 0 },
    });
    expect(roll).toHaveBeenCalledTimes(1);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("does not expose Finishing Attack for a worn item", () => {
    expect(() =>
      executeInanimateObjectDamageAttack(
        startedEncounter(true, true),
        session(true),
        request(true, "finishing-normal"),
      ),
    ).toThrow(/without a bearer/i);
  });

  it("omits the held-object penalty when the attacker has Improved Smash", () => {
    const actor = character("actor", damagePower(), [
      { id: "smash", advantageId: "quebrar_aprimorado", ranks: 1 },
    ]);
    const roll = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(20);
    const result = executeInanimateObjectDamageAttack(
      startedEncounter(true),
      session(true),
      request(true, "smash", "damage", actor),
      roll,
    );

    expect(result.summary.object?.attackPenalty).toBe(0);
    expect(
      result.engine.attack.execution.resolution.check.request.modifiers,
    ).not.toEqual(expect.arrayContaining([{ label: "Smash", value: -5 }]));
  });

  it("maps a failed Toughness resistance to the existing object adjudication event", () => {
    const roll = vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1);
    const result = executeInanimateObjectDamageAttack(
      startedEncounter(),
      session(),
      request(false, "finishing-normal", "bend-break-destroy"),
      roll,
    );

    expect(result.session.participants["object-1"].objectDamageState).toEqual({
      structuralState: "destroyed",
    });
    expect(result.engine.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: "adjudicate-object-damage",
          participantId: "object-1",
          intent: "bend-break-destroy",
          source: "toughness-check",
        }),
      ]),
    );
  });

  it("rejects incompatible object attack modes and missing holders", () => {
    expect(() =>
      executeInanimateObjectDamageAttack(
        startedEncounter(),
        session(),
        request(false, "smash"),
      ),
    ).toThrow(/held|holder/i);
    expect(() =>
      executeInanimateObjectDamageAttack(
        startedEncounter(true),
        session(true),
        request(true, "finishing-normal"),
      ),
    ).toThrow(/held|finishing/i);
  });
});
