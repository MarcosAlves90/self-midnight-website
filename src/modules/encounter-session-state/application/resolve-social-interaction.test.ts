import { describe, expect, it, vi } from "vitest";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { resolveSocialInteraction, type SocialInteractionCommand } from "./resolve-social-interaction";

const command = {
  type: "social-interaction", expectedVersion: 3, participantId: "actor", targetId: "holder",
  targetNature: "animal", communication: "cannot-understand", appearanceMatters: false, purpose: "change-attitude", difficulty: 10,
} as const satisfies SocialInteractionCommand;
const empathy = { id: "empathy", advantageId: "empatia_animal", ranks: 1 };
const attractive = { id: "attractive", advantageId: "atrativo", ranks: 1 };

describe("Social circumstances (Deluxe pp. 114, 118, 122, 125 and 131–132)", () => {
  it("removes the animal's normal −10 without requiring a shared language, but not for other targets", () => {
    const f = disarmFixture();
    const before = resolveSocialInteraction(f.encounter, f.session, command, f.actor, f.holder, () => 15);
    const actor = { ...f.actor, advantages: [empathy] };
    const after = resolveSocialInteraction(f.encounter, f.session, command, actor, f.holder, () => 15);
    expect(before.lastSocialInteraction).toMatchObject({ outcome: "failure", total: 5 });
    expect(after.lastSocialInteraction).toMatchObject({ outcome: "success", total: 15, animalEmpathy: true });
    expect(resolveSocialInteraction(f.encounter, f.session, { ...command, targetNature: "other" },
      actor, f.holder, () => 15).lastSocialInteraction).toEqual({
      participantId: "actor", targetId: "holder", purpose: "change-attitude", outcome: "success", total: 10, difficulty: 10,
    });
    const { lastSocialInteraction, ...state } = after;
    expect(lastSocialInteraction).toBeDefined();
    expect(state).toEqual(f.encounter);
  });

  it("uses +2/+5 only for suitable intents with a target receptive to the appearance", () => {
    const f = disarmFixture();
    const context = { ...command, targetNature: "other" as const, communication: "understands" as const,
      appearanceMatters: true, purpose: "seduce" as const };
    const actor = { ...f.actor, advantages: [attractive] };
    const roll = () => 12;
    expect(resolveSocialInteraction(f.encounter, f.session, context, actor, f.holder, roll).lastSocialInteraction)
      .toMatchObject({ total: 14, attractiveBonus: 2 });
    expect(resolveSocialInteraction(f.encounter, f.session, context,
      { ...actor, advantages: [{ ...attractive, ranks: 2 }] }, f.holder, roll).lastSocialInteraction)
      .toMatchObject({ total: 17, attractiveBonus: 5 });
    expect(resolveSocialInteraction(f.encounter, f.session, { ...context, appearanceMatters: false },
      actor, f.holder, roll).lastSocialInteraction?.total).toBe(12);
    const { difficulty: _dc, ...opposed } = context;
    expect(resolveSocialInteraction(f.encounter, f.session, { ...opposed, purpose: "coerce" },
      actor, f.holder, vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(8)).lastSocialInteraction)
      .toMatchObject({ total: 12, opposingTotal: 8 });
  });

  it("checks the real subject and matched versions before consuming dice", () => {
    const f = disarmFixture();
    const roll = vi.fn();
    expect(() => resolveSocialInteraction(f.encounter, f.session, command, f.actor,
      { ...f.holder, userId: "another" }, roll)).toThrow(/vinculadas/);
    expect(() => resolveSocialInteraction(f.encounter, f.session, { ...command, difficulty: -1 },
      f.actor, f.holder, roll)).toThrow(/CD/);
    expect(roll).not.toHaveBeenCalled();
  });
});

describe("Inimigo Favorito (Deluxe p. 136)", () => {
  it.each(["deceive", "coerce", "read-target", "observe"] as const)(
    "adds a +2 bonus for %s against a matching specific opponent only",
    (purpose) => {
      const f = disarmFixture();
      const custom = { category: "custom" as const, label: "Cultistas do Éclipse" };
      const actor = { ...f.actor, advantages: [
        { id: "favored", advantageId: "inimigo_favorito", ranks: 1, favoredFoeFocus: custom },
      ] };
      const common = { type: "social-interaction", expectedVersion: 3, participantId: "actor",
        targetId: "holder", targetNature: "other", communication: "understands", appearanceMatters: false,
        foeContext: { category: "custom", label: "cultistas do eclipse" } } as const;
      const action: SocialInteractionCommand = purpose === "observe"
        ? { ...common, purpose, difficulty: 15 } : { ...common, purpose };
      const dice = () => vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(4);
      const result = resolveSocialInteraction(f.encounter, f.session, action, actor, f.holder, dice());
      expect(result.lastSocialInteraction).toMatchObject({ total: 14, favoredFoe: true });
      expect(resolveSocialInteraction(f.encounter, f.session, {
        ...action, foeContext: { category: "soldier" },
      }, actor, f.holder, dice()).lastSocialInteraction?.total).toBe(12);
      expect(resolveSocialInteraction(f.encounter, f.session, {
        ...common, purpose: "change-attitude", difficulty: 15,
      }, actor, f.holder, dice()).lastSocialInteraction?.total).toBe(12);
    },
  );
});
