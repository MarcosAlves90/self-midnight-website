import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import { executeCharacterTeamWeakenAttack } from "./execute-character-team-weaken-attack";

function power(): Power {
  return {
    id: "drain",
    name: "Dreno",
    rank: 5,
    descriptors: [],
    modifiers: [],
    effects: [
      {
        id: "enfraquecer",
        name: "Enfraquecer",
        baseCost: 1,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "distancia",
        duration: "instantaneo",
      },
    ],
    effectOptions: {
      enfraquecer: {
        enfraquecerResistencia: "fortitude",
        enfraquecerAlvo: "forca",
      },
    },
  };
}

function character(id: string): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: [
      ["FOR", 1],
      ["VIG", 2],
      ["AGI", 3],
      ["DES", 4],
      ["LUT", 5],
      ["INT", 0],
      ["PRO", 1],
      ["PRE", 0],
    ].map(([attributeId, value]) => ({
      id: String(attributeId),
      name: String(attributeId),
      abbreviation: String(attributeId),
      color: "",
      value: Number(value),
      type: "attribute" as const,
    })),
    skills: [],
    powers: [power()],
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

function encounter() {
  let state = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor-1", 20],
    ["support-1", 10],
    ["target-1", 1],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        label: id,
        initiative,
        characterId: `char-${id}`,
      },
    }).state;
  }
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  return applyEncounterEvent(state, {
    type: "delay-turn",
    participantId: "actor-1",
  }).state;
}

function session() {
  let state = createSessionState();
  for (const id of ["actor-1", "support-1", "target-1"]) {
    state = applySessionEvent(state, {
      type: "register-participant",
      participantId: id,
      kind: "character",
    }).state;
  }
  return state;
}

describe("Team Attack Weaken node integration", () => {
  it("keeps character sheets immutable while persisting the weakened trait", () => {
    const actor = character("actor-1");
    const support = character("support-1");
    const target = character("target-1");
    const before = {
      actor: structuredClone(actor),
      support: structuredClone(support),
      target: structuredClone(target),
    };

    const result = executeCharacterTeamWeakenAttack(
      encounter(),
      session(),
      {
        targetId: "target-1",
        targetCharacter: target,
        members: [
          {
            participantId: "actor-1",
            powerId: "drain",
            effectId: "enfraquecer",
            role: "main",
            character: actor,
          },
          {
            participantId: "support-1",
            powerId: "drain",
            effectId: "enfraquecer",
            role: "support",
            character: support,
          },
        ],
      },
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1),
    );

    expect(result.summary.resistance?.outcome).toBe("failed");
    expect(
      result.session.participants["target-1"]?.weakenedTraits,
    ).toHaveLength(1);
    expect(actor).toEqual(before.actor);
    expect(support).toEqual(before.support);
    expect(target).toEqual(before.target);
  });
});
