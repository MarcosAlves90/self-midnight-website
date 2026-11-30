import { describe, expect, it, vi } from "vitest";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import { executeSceneObjectAttack } from "./execute-scene-object-attack";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const request = { participantId: "actor", targetId: "holder", objectId: "object" };
const mastery = { id: "adv-throw", advantageId: "maestria_em_arremesso", ranks: 2 };
const improvised = { id: "adv-close", advantageId: "arma_improvisada", ranks: 3 };

function fixture() {
  const original = disarmFixture();
  return {
    ...original,
    encounter: { ...original.encounter, participants: { ...original.encounter.participants,
      object: { ...original.encounter.participants.object, heldByParticipantId: "actor" },
    } },
    session: applySessionEvent(original.session, {
      type: "register-participant", participantId: "object", kind: "object",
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
