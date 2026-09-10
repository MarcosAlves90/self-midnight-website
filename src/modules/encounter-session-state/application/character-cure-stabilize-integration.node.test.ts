import { describe, expect, it } from "vitest";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import { executeCharacterCureStabilize } from "./execute-character-cure-stabilize";

const power: Power = {
  id: "stabilize",
  name: "Cura Estabilizadora",
  rank: 5,
  descriptors: ["biológico"],
  modifiers: [
    {
      id: "stabilize-extra",
      modifierId: "estabilizar",
      modifier: {
        id: "estabilizar",
        name: "Estabilizar",
        type: "extra",
        costPerRank: 1,
        description: "",
        appliesTo: ["cura"],
      },
      appliesTo: ["cura"],
    },
  ],
  effects: [
    {
      id: "cura",
      name: "Cura",
      baseCost: 2,
      description: "",
      category: "geral",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
};

function character(id: string): CharacterDocument {
  return {
    id: `char-${id}`,
    userId: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: [],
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
    },
    customDescriptors: [],
  };
}

function setup() {
  let encounter = createEncounterState("encounter");
  for (const [id, initiative] of [
    ["actor", 20],
    ["target", 10],
  ] as const) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant: {
        id,
        label: id,
        initiative,
        characterId: `char-${id}`,
      },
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
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "target-moribund",
      participantId: "target",
      conditionId: "moribundo",
      label: "Moribundo",
      components: ["condition"],
      duration: { kind: "until-recovery" },
    },
  }).state;

  return { encounter, session };
}

describe("character Cure Stabilize encounter node integration", () => {
  it("keeps the automatic result and action consumption together", () => {
    const { encounter, session } = setup();
    const result = executeCharacterCureStabilize(encounter, session, {
      actorId: "actor",
      targetId: "target",
      powerId: "stabilize",
      effectId: "cura",
      actorCharacter: character("actor"),
    });

    expect(result.summary.status).toBe("stabilized");
    expect(result.summary.automatic).toBe(true);
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.session.participants.target?.conditions).toEqual([]);
  });
});
