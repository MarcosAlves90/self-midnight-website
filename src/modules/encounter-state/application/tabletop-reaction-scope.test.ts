import { describe, expect, it } from "vitest";
import { createEncounterState } from "@/modules/encounter-state";
import type { EncounterState } from "../domain/types";
import type { FrozenDirectAttack } from "../domain/redirect-trick";
import { getTabletopReactionWindowActors } from "./tabletop-reaction-scope";

const attack: FrozenDirectAttack = {
  damageRank: 5, attackModifier: 6, criticalThreatMinimum: 20, penetratingRank: 0, incurable: false,
  powerId: "configured-hit", range: { range: "ranged", rank: 5 }, descriptors: [],
};
function turn(): EncounterState {
  return { ...createEncounterState("test-table"), activeParticipantId: "actor", started: true, round: 2,
    participants: {
      actor: { id: "actor", label: "Atacante", initiative: 10, userId: "one" },
      defender: { id: "defender", label: "Defensor", initiative: 9, userId: "two", defending: true },
      asset: { id: "asset", label: "Item", kind: "object", initiative: 0, heldByParticipantId: "actor" },
    },
  };
}

describe("tabletop reaction offering scope", () => {
  it("does not confer a reaction during a normal turn with no pending window", () => {
    expect(getTabletopReactionWindowActors(turn(), 7)).toEqual({});
  });
  it("offers Takedown only to the active actor for the recorded revision", () => {
    const state: EncounterState = { ...turn(), takedownWindow: {
      ...attack, actorId: "actor", priorTargetId: "minion", priorPosition: { x: 0, y: 0 },
      ranks: 1, round: 2, allowedVersion: 7,
    } };
    expect(getTabletopReactionWindowActors(state, 7)).toEqual({ "takedown-attack": "actor" });
    expect(getTabletopReactionWindowActors(state, 8)).toEqual({});
    expect(getTabletopReactionWindowActors({ ...state, activeParticipantId: "defender" }, 7)).toEqual({});
  });
  it("offers counter-Disarm only for the recorded defender while the triggering weapon is held", () => {
    const state: EncounterState = { ...turn(), pendingDisarmCounter: {
      attackerId: "actor", defenderId: "defender", weaponAssetId: "real-weapon", weaponObjectId: "asset",
      round: 2, allowedVersion: 7,
    } };
    expect(getTabletopReactionWindowActors(state, 7)).toEqual({ "counter-disarm": "defender" });
    expect(getTabletopReactionWindowActors(state, 8)).toEqual({});
    expect(getTabletopReactionWindowActors({ ...state, activeParticipantId: "defender" }, 7)).toEqual({});
  });
  it("offers the weapon response only to the guarding defender while the attacker holds the item", () => {
    const state: EncounterState = { ...turn(), defendedWeaponWindow: {
      attackerId: "actor", defenderId: "defender", objectId: "asset", round: 2, allowedVersion: 7, options: ["bind"],
    } };
    expect(getTabletopReactionWindowActors(state, 7)).toEqual({ "weapon-defense-reaction": "defender" });
    const withoutItem = { ...state, participants: { ...state.participants,
      asset: { ...state.participants.asset, heldByParticipantId: "defender" } } };
    expect(getTabletopReactionWindowActors(withoutItem, 7)).toEqual({});
    expect(getTabletopReactionWindowActors({ ...state, round: 3 }, 7)).toEqual({});
  });
});
