import { describe, expect, it, vi } from "vitest";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { discloseAssessment, executeAssessment } from "./execute-assessment";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const skill = (id: string, value: number) => ({
  ...INITIAL_SKILLS.find((item) => item.id === id)!,
  value,
});

function fixture() {
  const { encounter, session, actor, holder } = disarmFixture();
  return {
    encounter,
    session,
    actorId: "actor",
    targetId: "holder",
    actorSheet: {
      ...actor,
      skills: [skill("INTUICAO", 7)],
      advantages: [{ id: "eval", advantageId: "avaliacao", ranks: 1 }],
    },
    targetSheet: {
      ...holder,
      skills: [skill("ENGANACAO", 4), skill("INTUICAO", 19)],
    },
    gmId: "gm",
    callerId: "gm",
    accuratelyPerceived: true,
  };
}

describe("secret Assessment (Deluxe Handbook, printed p. 132)", () => {
  it("uses the linked sheets' Insight and Deception without changing the action budget or exposing a roll", () => {
    const input = fixture();
    const roll = vi.fn().mockReturnValueOnce(17).mockReturnValueOnce(8);
    const result = executeAssessment(input, roll);
    expect(roll).toHaveBeenCalledTimes(2);
    expect(result.encounter.actionsByParticipant).toEqual(
      input.encounter.actionsByParticipant,
    );
    expect(result.encounter).toEqual(input.encounter);
    expect(result.privateDraft).toEqual({
      ownerId: input.actorSheet.userId,
      degree: 3,
      outcome: "success",
    });
  });

  it("rejects wrong authority, missing advantage, unconfirmed perception, unlinked sheet and wrong turn before rolling", () => {
    const input = fixture();
    const roll = vi.fn();
    expect(() =>
      executeAssessment({ ...input, callerId: input.actorSheet.userId }, roll),
    ).toThrow(/mestre/);
    expect(() =>
      executeAssessment(
        { ...input, actorSheet: { ...input.actorSheet, advantages: [] } },
        roll,
      ),
    ).toThrow(/vantagem/);
    expect(() =>
      executeAssessment({ ...input, accuratelyPerceived: false }, roll),
    ).toThrow(/percebe/);
    expect(() =>
      executeAssessment(
        { ...input, targetSheet: { ...input.targetSheet, userId: "other" } },
        roll,
      ),
    ).toThrow(/vinculadas/);
    expect(() =>
      executeAssessment(
        {
          ...input,
          encounter: { ...input.encounter, activeParticipantId: "holder" },
        },
        roll,
      ),
    ).toThrow(/active participant/);
    expect(roll).not.toHaveBeenCalled();
  });

  it("uses the Handbook's failure degrees at exact five-point margins", () => {
    const input = fixture();
    const comparison = [
      { id: "dodge", label: "Esquiva", own: 3, opponent: 11 },
    ];
    const selection = {
      comparisons: comparison,
      misdirection: [{ id: "dodge", relative: "lower" as const }],
    };
    const fail = (targetDie: number) =>
      executeAssessment(
        input,
        vi.fn().mockReturnValueOnce(6).mockReturnValueOnce(targetDie),
      ).privateDraft;
    expect(fail(14)).toMatchObject({ outcome: "failure", degree: 1 });
    expect(() =>
      discloseAssessment(fail(14), input.actorSheet.userId, selection),
    ).toThrow(/dois graus/);
    expect(fail(15)).toMatchObject({ outcome: "failure", degree: 2 });
    expect(
      discloseAssessment(fail(15), input.actorSheet.userId, selection),
    ).toEqual({
      kind: "comparison",
      bonuses: [{ id: "dodge", label: "Esquiva", relative: "lower" }],
    });
  });

  it("checks the recipient and never exposes the secret degree or opposing values beyond the allowed choices", () => {
    const input = fixture();
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(12);
    const { privateDraft } = executeAssessment(input, roll);
    const selection = {
      comparisons: [{ id: "dodge", label: "Esquiva", own: 3, opponent: 11 }],
    };
    expect(privateDraft.degree).toBe(1);
    expect(() =>
      discloseAssessment(privateDraft, input.targetSheet.userId, selection),
    ).toThrow(/dono/);
    expect(() =>
      discloseAssessment(privateDraft, input.actorSheet.userId, {
        ...selection,
        exactBonusIds: ["dodge"],
      }),
    ).toThrow(/graduação/);
    expect(
      discloseAssessment(privateDraft, input.actorSheet.userId, selection),
    ).toEqual({
      kind: "comparison",
      bonuses: [{ id: "dodge", label: "Esquiva", relative: "higher" }],
    });
  });
});
