import { describe, expect, it, vi } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import type { Modifier, Power } from "@/modules/powers";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { executeCharacterNullifyArea } from "./execute-character-nullify-area";

const area: Modifier = {
  id: "area",
  name: "Área",
  type: "extra",
  costPerRank: 1,
  description: "",
};

function power(
  id: string,
  effectId: string,
  descriptors: string[],
  rank = 5,
  modifiers: Power["modifiers"] = [],
): Power {
  return {
    id,
    name: id,
    rank,
    descriptors,
    modifiers,
    effects: [
      {
        id: effectId,
        name: effectId,
        baseCost: 1,
        description: "",
        category: effectId === "nulificar" ? "controle" : "defesa",
        action: effectId === "nulificar" ? "padrao" : "nenhuma",
        range: effectId === "nulificar" ? "distancia" : "pessoal",
        duration: effectId === "nulificar" ? "instantaneo" : "continuo",
      },
    ],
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
    attributes: [
      {
        id: "DES",
        name: "Destreza",
        abbreviation: "DES",
        color: "",
        value: 4,
        type: "attribute",
      },
      {
        id: "VIG",
        name: "Vigor",
        abbreviation: "VIG",
        color: "",
        value: 2,
        type: "attribute",
      },
      {
        id: "PRE",
        name: "Presença",
        abbreviation: "PRE",
        color: "",
        value: 0,
        type: "attribute",
      },
    ],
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

describe("character Nullify Area node integration", () => {
  it("keeps the explicit multi-target boundary and canonical Area result together", () => {
    let encounter = createEncounterState("encounter");
    for (const [id, initiative] of [
      ["actor", 20],
      ["target", 10],
    ] as const) {
      encounter = applyEncounterEvent(encounter, {
        type: "add-participant",
        participant: { id, label: id, initiative, characterId: `char-${id}` },
      }).state;
    }
    encounter = applyEncounterEvent(encounter, {
      type: "start-encounter",
    }).state;
    let session = createSessionState();
    for (const id of ["actor", "target"]) {
      session = applySessionEvent(session, {
        type: "register-participant",
        participantId: id,
        kind: "character",
      }).state;
    }

    const result = executeCharacterNullifyArea(
      encounter,
      session,
      {
        actorId: "actor",
        powerId: "area",
        effectId: "nulificar",
        targets: [
          {
            targetId: "target",
            targetPowerId: "barrier",
            targetEffectId: "protecao",
          },
        ],
        actorCharacter: character("actor", [
          power("area", "nulificar", ["energia"], 5, [
            { id: "area-1", modifierId: "area", modifier: area },
          ]),
        ]),
        targetCharacters: {
          target: character("target", [
            power("barrier", "protecao", ["energia"], 1),
          ]),
        },
      },
      vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1),
    );

    expect(result.summary.targetIds).toEqual(["target"]);
    expect(result.summary.targets[0]?.targetEffectId).toBe("protecao");
    expect(result.summary.targets[0]?.outcome).toBe("nullified");
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.session).toEqual(session);
  });
});
