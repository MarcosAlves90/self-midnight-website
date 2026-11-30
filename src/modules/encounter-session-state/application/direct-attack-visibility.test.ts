import { describe, expect, it } from "vitest";
import { applyEncounterEvent, createEncounterState } from "../../encounter-state";
import { assertEncounterEventAuthorized } from "../../encounter-state/application/encounter-event-policy";
import { getDirectAttackVisibilityModifiers } from "./direct-attack-visibility";

function encounter() {
  let state = createEncounterState("visibility");
  for (const [id, x] of [["attacker", 0], ["target", 10]] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant", participant: { id, label: id, userId: id, initiative: 0, position: { x, y: 0 } },
    }).state;
  }
  return state;
}

const set = {
  type: "set-direct-attack-visibility",
  attackerId: "attacker", targetId: "target", cover: "partial", concealment: "known-location",
  expectedVersion: 1,
} as const;
const precise = [{
  id: "ranged-cover", advantageId: "ataque_preciso", ranks: 1,
  preciseAttackFocuses: ["ranged-cover" as const],
}];

describe("declared attack visibility", () => {
  it("applies only the chosen category and attack range", () => {
    const state = applyEncounterEvent(encounter(), set).state;
    expect(getDirectAttackVisibilityModifiers(state, "attacker", "target", "ranged", precise))
      .toEqual([{ label: "Ocultação", value: -5 }]);
    expect(getDirectAttackVisibilityModifiers(state, "attacker", "target", "close", precise))
      .toEqual([{ label: "Cobertura", value: -2 }, { label: "Ocultação", value: -5 }]);
    expect(getDirectAttackVisibilityModifiers(state, "target", "attacker", "close", precise)).toEqual([]);
  });

  it("does not reopen complete cover, an unknown location or a map blocker", () => {
    for (const override of [{ cover: "complete" }, { concealment: "unknown-location" }] as const) {
      const state = applyEncounterEvent(encounter(), { ...set, ...override }).state;
      expect(() => getDirectAttackVisibilityModifiers(state, "attacker", "target", "ranged", precise))
        .toThrow(/não está disponível/);
    }
    const blocked = applyEncounterEvent(applyEncounterEvent(encounter(), set).state, {
      type: "add-line-of-effect-blocker",
      blocker: { id: "wall", start: { x: 5, y: -1 }, end: { x: 5, y: 1 } },
    }).state;
    expect(() => getDirectAttackVisibilityModifiers(blocked, "attacker", "target", "ranged", precise))
      .toThrow(/linha de efeito/);
  });

  it("clears old sight adjudication if a combatant moves and returns", () => {
    const state = applyEncounterEvent(encounter(), set).state;
    const moved = applyEncounterEvent(state, { type: "set-position", participantId: "target", position: { x: 13, y: 0 } }).state;
    const returned = applyEncounterEvent(moved, { type: "set-position", participantId: "target", position: { x: 10, y: 0 } }).state;
    expect(returned.directAttackVisibility).toEqual([]);
  });

  it("does not let players set the adjudication", () => {
    const state = encounter();
    const authorization = { actorId: "attacker", isAdministrator: false, adminId: "gm",
      participantUserIds: ["attacker", "target"], state, event: set };
    expect(() => assertEncounterEventAuthorized(authorization)).toThrow(/mestre/);
    expect(() => assertEncounterEventAuthorized({ ...authorization, actorId: "gm", isAdministrator: true }))
      .not.toThrow();
  });
});
