import { describe, expect, it, vi } from "vitest";
import { applySessionEvent } from "@/modules/session-state";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { applyEncounterEvent } from "@/modules/encounter-state";
import {
  consumeEncounterFeint,
  isVulnerableToFeint,
} from "@/modules/encounter-state/domain/feint-maneuver";
import { executeFeint, parseFeintInput } from "./execute-feint";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const action = { actorId: "actor", targetId: "holder", expectedVersion: 3 };
const roll = (a: number, b: number) =>
  vi.fn().mockReturnValueOnce(a).mockReturnValueOnce(b);
const insight = {
  ...INITIAL_SKILLS.find((s) => s.id === "INTUICAO")!,
  value: 5,
};

describe("Feint (Deluxe Hero's Handbook, pp. 119 and 249)", () => {
  it("uses the better opposing skill and adds only directional vulnerability", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const result = executeFeint(
      encounter,
      session,
      action,
      actor,
      { ...holder, skills: [insight] },
      roll(18, 6),
    );
    expect(result.summary).toMatchObject({
      outcome: "success",
      opposeWith: "INTUICAO",
      expiresAfterRound: 2,
    });
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(encounter.participants.actor.feintManeuver).toBeUndefined();
    expect(isVulnerableToFeint(result.encounter, "actor", "holder")).toBe(true);
    expect(isVulnerableToFeint(result.encounter, "object", "holder")).toBe(
      false,
    );
    expect(isVulnerableToFeint(result.encounter, "actor", "object")).toBe(
      false,
    );
    expect(session.participants.holder.conditions).toEqual([]);
    expect(
      consumeEncounterFeint(result.encounter, "actor").participants.actor
        .feintManeuver,
    ).toBeUndefined();
  });

  it("expires at the end of the actor's next turn and survives the preceding turns", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    let next = executeFeint(
      encounter,
      session,
      action,
      actor,
      holder,
      roll(18, 6),
    ).encounter;
    while (next.round === 1) {
      expect(isVulnerableToFeint(next, "actor", "holder")).toBe(true);
      next = applyEncounterEvent(next, { type: "advance-turn" }).state;
    }
    expect(isVulnerableToFeint(next, "actor", "holder")).toBe(true);
    next = applyEncounterEvent(next, { type: "advance-turn" }).state;
    expect(next.participants.actor.feintManeuver).toBeUndefined();
  });

  it.each([false, true])("lets a dazed actor feint without a full action during surprise=%s", (surprise) => {
    const data = disarmFixture();
    const encounter = surprise
      ? {
          ...data.encounter,
          surpriseRound: { actingIds: ["actor"] },
          actionsByParticipant: {
            ...data.encounter.actionsByParticipant,
            actor: { standard: 1, move: 0, free: 1 },
          },
        }
      : data.encounter;
    const session = applySessionEvent(data.session, {
      type: "apply-condition",
      condition: { id: "dazed-before-turn", participantId: "actor", conditionId: "dazed", label: "Tonto", components: ["dazed"] },
    }).state;
    const next = executeFeint(encounter, session, action, data.actor, data.holder, roll(18, 6));
    expect(next.encounter.actionsByParticipant.actor).toEqual({ standard: 0, move: 0, free: 1 });
    expect(() => executeFeint(next.encounter, session, action, data.actor, data.holder, roll(18, 6))).toThrow();
    expect(() => applyEncounterEvent(encounter, { type: "spend-action", participantId: "actor", actionType: "full" }, session)).toThrow();
  });

  it("spends a standard action on a failed opposed check", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const result = executeFeint(
      encounter,
      session,
      action,
      actor,
      holder,
      roll(2, 20),
    );
    expect(result.summary.outcome).toBe("failed");
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(result.encounter.participants.actor.feintManeuver).toBeUndefined();
  });

  it("does not roll for a foreign sheet or submit a client-selected bonus", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const dice = vi.fn(() => 20);
    expect(() =>
      executeFeint(
        encounter,
        session,
        action,
        { ...actor, userId: "someone" },
        holder,
        dice,
      ),
    ).toThrow();
    expect(dice).not.toHaveBeenCalled();
    expect(parseFeintInput(action)).toEqual(action);
    expect(() => parseFeintInput({ ...action, bonus: 5 })).toThrow();
  });
});
