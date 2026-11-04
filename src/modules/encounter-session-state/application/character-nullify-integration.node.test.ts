import { describe, expect, it, vi } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { CharacterDocument } from "@/lib/types/character";
import type { Power } from "@/modules/powers";
import { executeCharacterNullify } from "./execute-character-nullify";

function power(id: string, effectId: string, descriptors: string[]): Power {
  return {
    id,
    name: id,
    rank: 5,
    descriptors,
    modifiers: [],
    effects: [
      {
        id: effectId,
        name: effectId,
        baseCost: 1,
        description: "",
        category: effectId === "nulificar" ? "controle" : "defesa",
        action: effectId === "nulificar" ? "padrao" : "nenhuma",
        range: effectId === "nulificar" ? "distancia" : "pessoal",
        duration: effectId === "nulificar" ? "instantaneo" : "permanente",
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

function setup() {
  let encounter = createEncounterState("encounter");
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: {
      id: "actor",
      label: "actor",
      initiative: 20,
      characterId: "char-actor",
    },
  }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: {
      id: "target",
      label: "target",
      initiative: 10,
      characterId: "char-target",
    },
  }).state;
  encounter = applyEncounterEvent(encounter, { type: "start-encounter" }).state;

  let session = createSessionState();
  session = applySessionEvent(session, {
    type: "register-participant",
    participantId: "actor",
    kind: "character",
  }).state;
  session = applySessionEvent(session, {
    type: "register-participant",
    participantId: "target",
    kind: "character",
  }).state;
  return { encounter, session };
}

describe("character Nullify encounter node integration", () => {
  it("keeps the persisted action boundary and canonical result together", () => {
    const { encounter, session } = setup();
    const result = executeCharacterNullify(
      encounter,
      session,
      {
        actorId: "actor",
        targetId: "target",
        powerId: "nullify",
        effectId: "nulificar",
        targetPowerId: "barrier",
        targetEffectId: "protecao",
        actorCharacter: character("actor", [
          power("nullify", "nulificar", ["energia"]),
        ]),
        targetCharacter: character("target", [
          power("barrier", "protecao", ["energia"]),
        ]),
      },
      vi
        .fn()
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1),
    );

    expect(result.summary.outcome).toBe("nullified");
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.session.participants.target).toBeDefined();
  });
});
