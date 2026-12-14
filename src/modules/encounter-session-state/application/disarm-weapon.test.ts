import { applySessionEvent } from "@/modules/session-state";
import { describe, expect, it, vi } from "vitest";
import type { CharacterAsset } from "@/modules/character-assets";
import {
  applyEncounterEvent,
  createEncounterState,
  type EncounterEventCommand,
} from "@/modules/encounter-state";
import { executeUnarmedDisarm } from "./execute-unarmed-disarm";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

function weapon(category: "melee" | "ranged"): CharacterAsset {
  return {
    id: "weapon",
    kind: "equipment",
    name: category === "melee" ? "Bastão" : "Pistola",
    pointCost: 6,
    profile: {
      kind: "weapon",
      category,
      effect: {
        effectId: "damage",
        rank: 3,
        strengthBased: category === "melee",
      },
      criticalRange: 20,
    },
  };
}

function armed(category: "melee" | "ranged", onHand = true) {
  const f = disarmFixture();
  const item = weapon(category);
  const session = {
    ...f.session,
    participants: {
      ...f.session.participants,
      actor: {
        ...f.session.participants.actor,
        equipmentAssets: [item],
        onHandAssetIds: onHand ? [item.id] : [],
      },
    },
  };
  const event: Extract<EncounterEventCommand, { type: "disarm-weapon" }> = {
    type: "disarm-weapon",
    participantId: "actor",
    objectId: "object",
    weaponAssetId: item.id,
    expectedVersion: 3,
    heldConfirmed: true,
    ...(category === "melee" ? { weaponObjectId: "map-weapon" } : {}),
  };
  let encounter = createEncounterState(f.encounter.id);
  const participants = [
    ...Object.values(f.encounter.participants),
    {
      id: "map-weapon",
      kind: "object" as const,
      label: item.name,
      initiative: -1,
      heldByParticipantId: "actor",
      position: { x: 0, y: 0 },
    },
  ];
  for (const participant of participants)
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant,
    }).state;
  encounter = applyEncounterEvent(encounter, { type: "start-encounter" }).state;
  return { ...f, encounter, session, event, item };
}

describe("armed disarm uses registered equipment (Handbook pp. 136, 247)", () => {
  it("uses the melee specialty, -2, and the strength-based damage rank in opposition", () => {
    const f = armed("melee");
    f.actor.skills = [
      {
        id: "trained",
        name: "Bastão",
        specialization: "Bastão",
        parentId: "COMBATE_CORPO_A_CORPO",
        attribute: "LUT",
        value: 2,
      },
    ];
    const d = vi
      .fn()
      .mockReturnValueOnce(12)
      .mockReturnValueOnce(14)
      .mockReturnValueOnce(3);
    const result = executeUnarmedDisarm(
      f.encounter,
      f.session,
      f.event,
      f.actor,
      f.holder,
      d,
    );
    expect(result.summary).toMatchObject({
      outcome: "dropped",
      attackTotal: 18,
      opposedDamage: 21,
      opposedStrength: 5,
      attackRange: "close",
      weaponLabel: "Bastão",
    });
    expect(
      result.encounter.participants.object.heldByParticipantId,
    ).toBeUndefined();
    expect(d).toHaveBeenCalledTimes(3);
  });

  it("applies circumstance damage once to the check, but a lost feature blocks the maneuver", () => {
    const fixture = armed("ranged");
    const penalty = applySessionEvent(fixture.session, {
      type: "damage-equipment", participantId: "actor", assetId: fixture.item.id,
      mode: "circumstance-penalty", source: "gm-adjudication",
    }).state;
    const original = executeUnarmedDisarm(fixture.encounter, fixture.session, fixture.event, fixture.actor, fixture.holder, () => 8);
    const damaged = executeUnarmedDisarm(fixture.encounter, penalty, fixture.event, fixture.actor, fixture.holder, () => 8);
    expect(damaged.summary.attackTotal).toBe(original.summary.attackTotal - 1);
    const unavailable = applySessionEvent(penalty, {
      type: "damage-equipment", participantId: "actor", assetId: fixture.item.id,
      mode: "feature-loss", source: "gm-adjudication",
    }).state;
    expect(() => executeUnarmedDisarm(fixture.encounter, unavailable, fixture.event, fixture.actor, fixture.holder, () => 8))
      .toThrow("arma não está empunhada ou disponível");
  });

  it("uses Dodge and -5 at distance, while Improved Disarm does not remove range penalties", () => {
    const f = armed("ranged");
    const farther = applyEncounterEvent(f.encounter, {
      type: "set-position",
      participantId: "holder",
      position: { x: 90, y: 0 },
    }).state;
    f.actor.advantages = [
      { id: "improved", advantageId: "desarme_aprimorado", ranks: 1 },
    ];
    const d = vi
      .fn()
      .mockReturnValueOnce(17)
      .mockReturnValueOnce(14)
      .mockReturnValueOnce(3);
    const result = executeUnarmedDisarm(
      farther,
      f.session,
      f.event,
      f.actor,
      f.holder,
      d,
    );
    expect(result.summary).toMatchObject({
      attackTotal: 15,
      attackDifficulty: 10,
      opposedDamage: 17,
      attackRange: "ranged",
      outcome: "dropped",
    });
    f.actor.advantages = [];
    const normal = executeUnarmedDisarm(
      farther,
      f.session,
      f.event,
      f.actor,
      f.holder,
      () => 14,
    );
    expect(normal.summary).toMatchObject({ attackTotal: 7, outcome: "miss" });
  });

  it("does not roll with a stowed, depleted, or unregistered weapon", () => {
    const f = armed("ranged", false);
    const d = vi.fn(() => 20);
    expect(() =>
      executeUnarmedDisarm(
        f.encounter,
        f.session,
        f.event,
        f.actor,
        f.holder,
        d,
      ),
    ).toThrow(/arma/);
    const depleted = {
      ...f.session,
      participants: {
        ...f.session.participants,
        actor: {
          ...f.session.participants.actor,
          onHandAssetIds: [f.item.id],
          sessionEquipment: { depletedWeaponIds: [f.item.id] },
        },
      },
    };
    expect(() =>
      executeUnarmedDisarm(
        f.encounter,
        depleted,
        f.event,
        f.actor,
        f.holder,
        d,
      ),
    ).toThrow(/arma/);
    expect(d).not.toHaveBeenCalled();
  });
  it("opens one immediate reaction after failed melee opposition; dropping disables the mapped weapon", () => {
    const f = armed("melee");
    const dice = [15, 2, 20];
    const failed = executeUnarmedDisarm(
      f.encounter,
      f.session,
      f.event,
      f.actor,
      f.holder,
      () => dice.shift()!,
    );
    expect(failed.summary.outcome).toBe("retained");
    expect(failed.encounter.pendingDisarmCounter).toMatchObject({
      attackerId: "actor",
      defenderId: "holder",
      weaponObjectId: "map-weapon",
      allowedVersion: 4,
    });
    const command: Extract<EncounterEventCommand, { type: "counter-disarm" }> =
      {
        type: "counter-disarm",
        participantId: "holder",
        objectId: "map-weapon",
        heldConfirmed: true,
        expectedVersion: 4,
      };
    const roll = vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(3);
    expect(() =>
      executeUnarmedDisarm(
        failed.encounter,
        failed.session,
        { ...command, expectedVersion: 5 },
        f.holder,
        f.actor,
        roll,
      ),
    ).toThrow(/janela/);
    expect(roll).not.toHaveBeenCalled();
    const result = executeUnarmedDisarm(
      failed.encounter,
      failed.session,
      command,
      f.holder,
      f.actor,
      roll,
    );
    expect(roll).toHaveBeenCalledTimes(2);
    expect(result.summary).toMatchObject({
      wasCounter: true,
      outcome: "dropped",
    });
    expect(
      result.encounter.participants["map-weapon"].heldByParticipantId,
    ).toBeUndefined();
    expect(result.encounter.actionsByParticipant).toEqual(
      failed.encounter.actionsByParticipant,
    );
    expect(result.session.participants.actor.onHandAssetIds).toEqual([]);
    expect(result.encounter.pendingDisarmCounter).toBeUndefined();
    expect(() =>
      executeUnarmedDisarm(
        result.encounter,
        result.session,
        command,
        f.holder,
        f.actor,
        roll,
      ),
    ).toThrow(/janela/);
  });

  it("does not allow a reaction when Improved Disarm was used or a melee attack missed", () => {
    const f = armed("melee");
    const miss = executeUnarmedDisarm(
      f.encounter,
      f.session,
      f.event,
      f.actor,
      f.holder,
      () => 1,
    );
    expect(miss.encounter.pendingDisarmCounter).toBeUndefined();
    f.actor.advantages = [
      { id: "improved", advantageId: "desarme_aprimorado", ranks: 1 },
    ];
    const dice = [15, 2, 20];
    const result = executeUnarmedDisarm(
      f.encounter,
      f.session,
      f.event,
      f.actor,
      f.holder,
      () => dice.shift()!,
    );
    expect(result.summary.outcome).toBe("retained");
    expect(result.encounter.pendingDisarmCounter).toBeUndefined();
  });
});
