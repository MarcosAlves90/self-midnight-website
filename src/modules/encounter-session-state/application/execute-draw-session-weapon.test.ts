import { describe, expect, it } from "vitest";
import {
  listUsableSessionWeapons,
  SESSION_EQUIPMENT_PRESETS,
} from "@/modules/character-assets/domain/session-equipment";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { executeDrawSessionWeapon } from "./execute-draw-session-weapon";

const participantId = "hero";
const assetId = "hero-sidearm";
const request = { participantId, assetId };
const character = { id: "sheet", advantages: [] };
const trained = {
  ...character,
  advantages: [{ id: "adv", advantageId: "sacar_rapido", ranks: 1 }],
};

function fixture() {
  const registration = applyEncounterEvent(createEncounterState("draw"), {
    type: "add-participant",
    participant: { id: participantId, characterId: character.id, label: "Hero", initiative: 20 },
  }).state;
  const encounter = applyEncounterEvent(registration, { type: "start-encounter" }).state;
  const { profile, label, pointCost } = SESSION_EQUIPMENT_PRESETS["light-pistol"];
  const inventory = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId,
    kind: "character",
    equipmentAssets: [{ id: assetId, kind: "equipment", name: label, profile, pointCost }],
  }).state;
  const stowed = applySessionEvent(inventory, {
    type: "adjudicate-session-equipment",
    ...request,
    mode: "put-away",
  }).state;
  return { encounter, inventory, stowed };
}

describe("draw a sheet's equipped weapon in an encounter", () => {
  it("spends a move when untrained and none when the linked sheet has Quick Draw", () => {
    const { encounter, stowed } = fixture();
    const ordinary = executeDrawSessionWeapon(encounter, stowed, request, character);
    const free = executeDrawSessionWeapon(encounter, stowed, request, trained);
    expect(ordinary.actionType).toBe("move");
    expect(ordinary.encounter.actionsByParticipant[participantId].move).toBe(0);
    expect(free.actionType).toBe("free");
    expect(free.encounter.actionsByParticipant[participantId].move).toBe(1);
    expect(free.encounter.actionsByParticipant[participantId].standard).toBe(1);
    expect(free.session).toEqual(ordinary.session);
    expect(listUsableSessionWeapons(free.session, participantId).map(({ id }) => id)).toEqual([assetId]);
    expect(listUsableSessionWeapons(stowed, participantId)).toEqual([]);
  });

  it("rejects an unmarked asset, replay, and mismatched character", () => {
    const { encounter, inventory, stowed } = fixture();
    expect(() => executeDrawSessionWeapon(encounter, inventory, request, trained))
      .toThrow(/guardada/);
    expect(() => executeDrawSessionWeapon(encounter, stowed, request, { ...trained, id: "other" }))
      .toThrow(/ficha vinculada/);
    const drawn = executeDrawSessionWeapon(encounter, stowed, request, trained);
    expect(() => executeDrawSessionWeapon(drawn.encounter, drawn.session, request, trained))
      .toThrow(/guardada/);
  });

  it("does not draw normally with an exhausted move budget or freely when incapacitated", () => {
    const { encounter, stowed } = fixture();
    const spent = applyEncounterEvent(encounter, {
      type: "spend-action",
      participantId,
      actionType: "move",
    }).state;
    expect(() => executeDrawSessionWeapon(spent, stowed, request, character)).toThrow();
    expect(executeDrawSessionWeapon(spent, stowed, request, trained).actionType).toBe("free");
    const incapacitated = applySessionEvent(stowed, {
      type: "apply-condition",
      condition: {
        id: "out",
        participantId,
        conditionId: "incapacitated",
        label: "Incapacitado",
        components: ["action"],
      },
    }).state;
    expect(() => executeDrawSessionWeapon(encounter, incapacitated, request, trained)).toThrow();
    expect(listUsableSessionWeapons(incapacitated, participantId)).toEqual([]);
  });
});
