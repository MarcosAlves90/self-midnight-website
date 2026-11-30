import { describe, expect, it, vi } from "vitest";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { advanceEncounterTurn } from "../domain/advance-encounter-turn";
import { applySessionEvent, getSessionActionRestriction } from "@/modules/session-state";
import { getDazeSkills } from "@/modules/advantages/domain/daze-focus";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { executeDaze, type DazeCommand } from "./execute-daze";

const command: DazeCommand = {
  type: "daze", expectedVersion: 3, participantId: "actor",
  targetId: "holder", skillId: "ENGANACAO", interaction: "understands",
};

function fixture() {
  const base = disarmFixture();
  return {
    ...base,
    actor: {
      ...base.actor,
      advantages: [{ id: "daze-1", advantageId: "atordoar", ranks: 1,
        dazeSkillIds: ["ENGANACAO"] as ("ENGANACAO" | "INTIMIDACAO")[] }],
    },
  };
}

describe("Atordoar (Deluxe pp. 114, 134)", () => {
  it("applies Tonto, not Stunned, until the end of the actor's next turn", () => {
    const f = fixture();
    const result = executeDaze(f.encounter, f.session, command, f.actor, f.holder,
      vi.fn().mockReturnValueOnce(18).mockReturnValueOnce(4));
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.encounter.lastDaze).toMatchObject({ outcome: "dazed", checkTotal: 18 });
    expect(result.session.participants.holder.conditions).toMatchObject([{
      conditionId: "tonto", duration: { kind: "turns", remaining: 2, anchorParticipantId: "actor" },
    }]);
    expect(getSessionActionRestriction(result.session, "holder")).toBe("dazed");

    let next = advanceEncounterTurn(result.encounter, JSON.parse(JSON.stringify(result.session)));
    expect(next.encounter.activeParticipantId).toBe("holder");
    expect(next.session.participants.holder.conditions[0].duration).toMatchObject({ remaining: 1, anchorParticipantId: "actor" });
    while (next.encounter.activeParticipantId !== "actor") next = advanceEncounterTurn(next.encounter, next.session);
    expect(getSessionActionRestriction(next.session, "holder")).toBe("dazed");
    const expired = advanceEncounterTurn(next.encounter, next.session);
    expect(expired.session.participants.holder.conditions).toEqual([]);
    expect(f.session.participants.holder.conditions).toEqual([]);
  });

  it("uses the target's strongest same skill, Insight or Will and retains no condition on loss", () => {
    const f = fixture();
    const actor = { ...f.actor, advantages: [{ ...f.actor.advantages[0], ranks: 2,
      dazeSkillIds: ["ENGANACAO", "INTIMIDACAO"] as ("ENGANACAO" | "INTIMIDACAO")[] }] };
    const target = {
      ...f.holder,
      skills: INITIAL_SKILLS.filter(({ id }) => ["ENGANACAO", "INTIMIDACAO", "INTUICAO"].includes(id))
        .map((skill) => ({ ...skill, value: skill.id === "INTIMIDACAO" ? 9 : skill.id === "INTUICAO" ? 4 : 1 })),
    };
    const result = executeDaze(f.encounter, f.session, { ...command, skillId: "INTIMIDACAO" },
      actor, target, vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(6));
    expect(result.encounter.lastDaze).toMatchObject({
      outcome: "failed", resistance: "same-skill", checkTotal: 10, resistanceTotal: 15,
    });
    expect(result.session).toBe(f.session);
    const resultB = executeDaze(f.encounter, f.session, command, actor,
      { ...target, defenses: { ...target.defenses!, vontade: 12 } },
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(5));
    expect(resultB.encounter.lastDaze).toMatchObject({ outcome: "failed", resistance: "will" });
  });

  it("requires the actual linked sheet and purchased skill; cannot act with Stunned", () => {
    const f = fixture();
    const dice = vi.fn();
    expect(getDazeSkills([{ ...f.actor.advantages[0], dazeSkillIds: ["ENGANACAO", "INTIMIDACAO"] }]).size).toBe(0);
    expect(getDazeSkills([{ ...f.actor.advantages[0], dazeSkillIds: undefined }]).size).toBe(0);
    expect(() => executeDaze(f.encounter, f.session, { ...command, skillId: "INTIMIDACAO" }, f.actor, f.holder, dice)).toThrow(/graduação/);
    expect(() => executeDaze(f.encounter, f.session, command, f.actor, { ...f.holder, userId: "other" }, dice)).toThrow(/fichas/);
    const stunned = applySessionEvent(f.session, { type: "apply-condition", condition: {
      id: "stun", participantId: "actor", conditionId: "atordoado", label: "Atordoado", components: ["stunned"],
    }}).state;
    expect(() => executeDaze(f.encounter, stunned, command, f.actor, f.holder, dice)).toThrow();
    expect(dice).not.toHaveBeenCalled();
  });

  it("spends one attempt without rolling on an immune or unaware target; communication only penalizes", () => {
    const f = fixture();
    const roll = vi.fn();
    for (const interaction of ["unaware", "immune"] as const) {
      const next = executeDaze(f.encounter, f.session, { ...command, interaction }, f.actor, f.holder, roll);
      expect(next.encounter.lastDaze?.outcome).toBe("blocked");
      expect(next.encounter.actionsByParticipant.actor.standard).toBe(0);
      expect(next.session).toBe(f.session);
    }
    expect(roll).not.toHaveBeenCalled();
    expect(executeDaze(f.encounter, f.session, { ...command, interaction: "cannot-understand" },
      f.actor, f.holder, vi.fn().mockReturnValueOnce(16).mockReturnValueOnce(4)).encounter.lastDaze?.checkTotal)
      .toBe(11);
  });
});
