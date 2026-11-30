import { describe, expect, it, vi } from "vitest";
import { applyEncounterEvent, type EncounterState } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import { executeDefenseWeaponReaction } from "./execute-defense-weapon-reaction";
import { executeSceneObjectAttack } from "./execute-scene-object-attack";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const request = { participantId: "actor", targetId: "holder", objectId: "object", expectedVersion: 3 };
const mastery = { id: "adv-throw", advantageId: "maestria_em_arremesso", ranks: 2 };
const improvised = { id: "adv-close", advantageId: "arma_improvisada", ranks: 3 };

function fixture(): ReturnType<typeof disarmFixture> {
  const original = disarmFixture();
  return {
    ...original,
    encounter: { ...original.encounter, participants: { ...original.encounter.participants,
      object: { ...original.encounter.participants.object, heldByParticipantId: "actor" },
    } } satisfies EncounterState,
    session: applySessionEvent(original.session, {
      type: "register-participant", participantId: "object", kind: "object",
      objectProfile: { material: "wood", baseToughness: 3, thicknessRankAdjustment: 0 },
    }).state,
  };
}

describe("fictional improvised and thrown encounter objects", () => {
  it("applies the unarmed specialization and only the extra Improvised Weapon ranks to Damage", () => {
    const { encounter, session, actor, holder } = fixture();
    const skill = {
      id: "unarmed", name: "Desarmado", attribute: "LUT", value: 2,
      parentId: "COMBATE_CORPO_A_CORPO", specialization: "Desarmado",
    } as (typeof actor.skills)[number];
    const result = executeSceneObjectAttack(encounter, session, {
      ...request, mode: "improvised-close", baseDamageRank: 2, strengthBased: false,
    }, { ...actor, skills: [skill], advantages: [improvised] }, holder,
    vi.fn().mockReturnValueOnce(8).mockReturnValueOnce(19));
    expect(result.summary).toMatchObject({ outcome: "hit", attackTotal: 16, effectiveDamageRank: 4 });
    expect(result.encounter.participants.object.heldByParticipantId).toBe("actor");
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  });

  it("uses Mastery's ranks for harmless Damage but the stronger range, and releases the object once", () => {
    const { encounter, session, actor, holder } = fixture();
    const positioned = applyEncounterEvent(encounter, {
      type: "set-position", participantId: "holder", position: { x: 90, y: 0 },
    }).state;
    const trained = { ...actor, advantages: [mastery] };
    const intent = { ...request, mode: "harmless-thrown" } as const;
    const result = executeSceneObjectAttack(positioned, session, intent, trained, holder,
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(20));
    expect(result.summary).toMatchObject({ outcome: "hit", attackTotal: 15, effectiveDamageRank: 2 });
    expect(result.encounter.participants.object).toMatchObject({ position: { x: 90, y: 0 } });
    expect(result.encounter.participants.object.heldByParticipantId).toBeUndefined();
    expect(() => executeSceneObjectAttack(result.encounter, result.session, intent, trained, holder, () => 20))
      .toThrow(/empunhar/);
  });

  it("adds Mastery to defined thrown weapon Damage without increasing its declared range", () => {
    const { encounter, session, actor, holder } = fixture();
    const trained = { ...actor, advantages: [mastery] };
    const intent = { ...request, mode: "thrown-weapon", baseDamageRank: 3, strengthBased: true, baseRangeRank: 1 } as const;
    const clear = executeSceneObjectAttack(encounter, session, intent, trained, holder, () => 20);
    expect(clear.summary.effectiveDamageRank).toBe(9);
    const outside = applyEncounterEvent(encounter, {
      type: "set-position", participantId: "holder", position: { x: 150, y: 0 },
    }).state;
    const die = vi.fn(() => 20);
    expect(() => executeSceneObjectAttack(outside, session, intent, trained, holder, die)).toThrow(/fora de alcance/);
    expect(die).not.toHaveBeenCalled();
  });

  it("does not allow untrained harmless use, unheld items, or damage beyond Power Level", () => {
    const { encounter, session, actor, holder } = fixture();
    const die = vi.fn(() => 20);
    expect(() => executeSceneObjectAttack(encounter, session, { ...request, mode: "harmless-thrown" }, actor, holder, die))
      .toThrow(/Maestria/);
    const notHeld = disarmFixture();
    expect(() => executeSceneObjectAttack(notHeld.encounter, session,
      { ...request, mode: "harmless-thrown" }, { ...actor, advantages: [mastery] }, holder, die))
      .toThrow(/empunhar/);
    expect(() => executeSceneObjectAttack(encounter, session, {
      ...request, mode: "improvised-close", baseDamageRank: 2, strengthBased: false,
    }, { ...actor, advantages: [improvised], status: { ...actor.status, powerLevel: 4 } }, holder, die))
      .toThrow(/Nível de Poder/);
    expect(die).not.toHaveBeenCalled();
  });
});

describe("exact successful Defend reactions against the held scene weapon", () => {
  function defended() {
    const { encounter, session, actor, holder } = fixture();
    const target = { ...holder, advantages: [
      { id: "b", advantageId: "travar_arma", ranks: 1 },
      { id: "q", advantageId: "quebrar_arma", ranks: 1 },
      { id: "s", advantageId: "quebrar_aprimorado", ranks: 1 },
    ] };
    const state = { ...encounter, participants: { ...encounter.participants,
      holder: { ...encounter.participants.holder, defending: true as const },
    } };
    const outcome = executeSceneObjectAttack(state, session, {
      ...request, mode: "improvised-close", baseDamageRank: 2, strengthBased: false,
    }, actor, target, vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(1));
    return { state, encounter, after: outcome.encounter, session: outcome.session, actor, target };
  }

  it("consumes the exact Bind reaction once, with normal Disarm but no additional standard action", () => {
    const { after, session, actor, target } = defended();
    expect(after.defendedWeaponWindow).toMatchObject({
      attackerId: "actor", defenderId: "holder", objectId: "object",
      allowedVersion: 4, options: ["bind", "break"],
    });
    const trial = { kind: "bind", defenderId: "holder", expectedVersion: 4 } as const;
    const staleDie = vi.fn(() => 20);
    expect(() => executeDefenseWeaponReaction(after, session, { ...trial, expectedVersion: 5 }, target, actor, staleDie))
      .toThrow(/recente/);
    expect(staleDie).not.toHaveBeenCalled();
    const result = executeDefenseWeaponReaction(after, session, trial, target, actor,
      vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(19).mockReturnValueOnce(1));
    expect(result.encounter.lastWeaponDefenseReaction?.outcome).toBe("dropped");
    expect(result.encounter.participants.object.heldByParticipantId).toBeUndefined();
    expect(result.encounter.actionsByParticipant).toEqual(after.actionsByParticipant);
    expect(() => executeDefenseWeaponReaction(result.encounter, result.session, trial, target, actor, staleDie))
      .toThrow(/recente/);
  });

  it("breaks only the held object using normal durability, and an ordinary miss cannot open the reaction", () => {
    const { after, session, actor, target, encounter } = defended();
    const reaction = { kind: "break", defenderId: "holder", expectedVersion: 4 } as const;
    const result = executeDefenseWeaponReaction(after, session, reaction, target, actor,
      vi.fn().mockReturnValueOnce(20).mockReturnValueOnce(1));
    expect(result.encounter.lastWeaponDefenseReaction?.outcome).toBe("damaged");
    expect(result.session.participants.actor.damage).toBe(0);
    expect(result.encounter.defendedWeaponWindow).toBeUndefined();
    const ordinary = executeSceneObjectAttack(encounter, session, {
      ...request, mode: "improvised-close", baseDamageRank: 2, strengthBased: false,
    }, actor, target, () => 1);
    expect(ordinary.encounter.defendedWeaponWindow).toBeUndefined();
  });
});
