import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
  type EncounterEventCommand,
} from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";

export function disarmCharacter(
  id: string,
  strength: number,
  fighting: number,
): CharacterDocument {
  return {
    id: "char-" + id,
    userId: id,
    version: 1,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    identity: { name: id, heroName: id } as CharacterDocument["identity"],
    attributes: [
      ["FOR", strength],
      ["LUT", fighting],
      ["AGI", 0],
      ["VIG", 0],
      ["DES", 0],
      ["INT", 0],
      ["PRO", 0],
      ["PRE", 0],
    ].map(([key, value]) => ({
      id: String(key),
      name: String(key),
      abbreviation: String(key),
      color: "",
      type: "attribute",
      value: Number(value),
    })),
    skills: [],
    powers: [],
    advantages: [],
    customDescriptors: [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: 0,
    },
  };
}

export function disarmFixture() {
  let encounter = createEncounterState("disarm-encounter");
  for (const participant of [
    {
      id: "actor",
      userId: "actor",
      characterId: "char-actor",
      label: "Actor",
      initiative: 20,
      position: { x: 0, y: 0 },
    },
    {
      id: "holder",
      userId: "holder",
      characterId: "char-holder",
      label: "Holder",
      initiative: 10,
      position: { x: 3, y: 4 },
    },
    {
      id: "object",
      label: "Object",
      initiative: 0,
      kind: "object" as const,
      heldByParticipantId: "holder",
    },
  ])
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant,
    }).state;
  encounter = applyEncounterEvent(encounter, { type: "start-encounter" }).state;

  let session = createSessionState();
  for (const participantId of ["actor", "holder"]) {
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId,
      kind: "character",
    }).state;
  }
  const event: Extract<EncounterEventCommand, { type: "disarm-unarmed" }> = {
    type: "disarm-unarmed",
    participantId: "actor",
    objectId: "object",
    expectedVersion: 3,
    heldConfirmed: true,
    catchOnSuccess: false,
  };
  return {
    encounter,
    session,
    event,
    actor: disarmCharacter("actor", 4, 6),
    holder: disarmCharacter("holder", 2, 0),
  };
}
