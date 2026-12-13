import { describe, expect, it } from "vitest";
import type { CharacterAsset } from "@/modules/character-assets";
import { planAlternateEquipmentChange } from "@/modules/character-assets/domain/alternate-equipment";
import {
  getEquippedSessionShield,
  listUsableSessionWeapons,
} from "@/modules/character-assets/domain/session-equipment";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { executeSwitchAlternateEquipment } from "./execute-switch-alternate-equipment";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

describe("switch ordinary alternate equipment during a turn", () => {
  it("uses a free action once for the group without spending any Hero Points", () => {
    const { encounter, actor } = disarmFixture();
    const gear: CharacterAsset[] = [
      {
        id: "shield",
        name: "Escudo de treino",
        kind: "equipment",
        pointCost: 4,
        profile: { kind: "armor", category: "shield", activeDefenseBonus: 2 },
      },
      {
        id: "mode",
        name: "Modo de treino",
        kind: "equipment",
        pointCost: 4,
        profile: {
          kind: "weapon",
          category: "ranged",
          effect: { effectId: "dano", rank: 2 },
          criticalRange: 20,
        },
      },
    ];
    const planned = planAlternateEquipmentChange(gear, {
      groupId: "gear",
      label: "Cinto",
      memberIds: ["shield", "mode"],
    });
    if (planned.status !== "ready") throw Error("setup");
    const session = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "actor",
      kind: "character",
      equipmentAssets: planned.assets,
      equipmentBudgetVerified: true,
      verifiedAlternateEquipmentGroupIds: ["gear"],
    }).state;
    expect(() =>
      executeSwitchAlternateEquipment(
        encounter,
        session,
        { participantId: "actor", assetId: "mode" },
        actor,
      ),
    ).toThrow(/preparar/);

    const readied = applySessionEvent(session, {
      type: "adjudicate-session-equipment",
      participantId: "actor",
      assetId: "shield",
      mode: "ready",
    }).state;
    const switched = executeSwitchAlternateEquipment(
      encounter,
      readied,
      { participantId: "actor", assetId: "mode" },
      actor,
    );
    expect(switched.actionType).toBe("free");
    expect(switched.encounter.actionsByParticipant.actor).toMatchObject({
      standard: encounter.actionsByParticipant.actor.standard,
      move: encounter.actionsByParticipant.actor.move,
      free: encounter.actionsByParticipant.actor.free,
    });
    expect(switched.session.participants.actor.heroPoints).toEqual(
      readied.participants.actor.heroPoints,
    );
    expect(
      listUsableSessionWeapons(switched.session, "actor").map(({ id }) => id),
    ).toEqual(["mode"]);
    expect(getEquippedSessionShield(switched.session, "actor")).toBeUndefined();
    expect(() =>
      executeSwitchAlternateEquipment(
        switched.encounter,
        switched.session,
        { participantId: "actor", assetId: "shield" },
        actor,
      ),
    ).toThrow(/uma vez/);

    const later = applyEncounterEvent(switched.encounter, {
      type: "advance-turn",
    }).state;
    expect(() =>
      executeSwitchAlternateEquipment(
        later,
        switched.session,
        { participantId: "actor", assetId: "shield" },
        actor,
      ),
    ).toThrow(/turno/);
    let returned = later;
    for (let i = 0; i < 4 && returned.activeParticipantId !== "actor"; i++)
      returned = applyEncounterEvent(returned, { type: "advance-turn" }).state;
    expect(returned.round).toBeGreaterThan(encounter.round);
    const back = executeSwitchAlternateEquipment(
      returned,
      switched.session,
      { participantId: "actor", assetId: "shield" },
      actor,
    );
    expect(getEquippedSessionShield(back.session, "actor")?.asset.id).toBe(
      "shield",
    );
    expect(listUsableSessionWeapons(back.session, "actor")).toEqual([]);
  });
});
