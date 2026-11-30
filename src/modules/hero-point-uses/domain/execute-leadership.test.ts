import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { describe, expect, it } from "vitest";
import { executeLeadership } from "./execute-leadership";

const authority = {
  actorAdvantages: [{ id: "lead", advantageId: "lideranca", ranks: 1 }],
  alliedInteractionConfirmed: true,
};
const request = { actorId: "actor", allyId: "ally", conditionInstanceId: "selected" };

function fixture(conditionId = "atordoado") {
  let encounter = createEncounterState("fortune");
  let session = createSessionState();
  for (const [id, initiative] of [["actor", 30], ["ally", 20], ["other", 10]] as const) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant", participant: { id, label: id, initiative },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant", participantId: id, kind: "character",
    }).state;
  }
  encounter = applyEncounterEvent(encounter, { type: "start-encounter" }).state;
  for (const [id, participantId, condition] of [
    ["selected", "ally", conditionId], ["another", "ally", "fatigado"], ["other-only", "other", "tonto"],
  ] as const) {
    session = applySessionEvent(session, {
      type: "apply-condition", condition: { id, participantId, conditionId: condition, label: condition, components: ["condition"] },
    }).state;
  }
  return { encounter, session };
}

describe("Leadership", () => {
  it.each(["tonto", "atordoado", "fatigado"])("removes only the selected %s, charges only the leader and spends their standard action", (condition) => {
    const { encounter, session } = fixture(condition);
    const next = executeLeadership(encounter, session, request, authority);
    expect(next.removed.id).toBe("selected");
    expect(next.session.participants.actor.heroPoints).toBe(session.participants.actor.heroPoints - 1);
    expect(next.session.participants.ally.heroPoints).toBe(session.participants.ally.heroPoints);
    expect(next.session.participants.ally.conditions.map((e) => e.id)).toEqual(["another"]);
    expect(next.session.participants.other).toEqual(session.participants.other);
    expect(next.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(() => executeLeadership(next.encounter, next.session, request, authority)).toThrow(/ocorrência/);
  });

  it("does not debit points or actions for an invalid condition, ally, or determination", () => {
    const { encounter, session } = fixture("vulneravel");
    const initial = JSON.stringify({ encounter, session });
    expect(() => executeLeadership(encounter, session, request, authority)).toThrow(/ocorrência/);
    expect(() => executeLeadership(encounter, session, { ...request, allyId: "actor" }, authority)).toThrow(/outro combatente/);
    expect(() => executeLeadership(encounter, session, { ...request, conditionInstanceId: "other-only" }, authority)).toThrow(/ocorrência/);
    expect(() => executeLeadership(encounter, session, request, { ...authority, alliedInteractionConfirmed: false })).toThrow(/interagir/);
    expect(() => executeLeadership(encounter, session, request, { ...authority, actorAdvantages: [] })).toThrow(/Liderança/);
    expect(JSON.stringify({ encounter, session })).toBe(initial);
  });

  it("keeps the valid condition and budget when the leader lacks a point", () => {
    const { encounter, session } = fixture();
    const noBalance: typeof session = {
      ...session, participants: { ...session.participants, actor: { ...session.participants.actor, heroPoints: 0 } },
    };
    expect(() => executeLeadership(encounter, noBalance, request, authority)).toThrow(/balance/);
    expect(encounter.actionsByParticipant.actor.standard).toBe(1);
    expect(noBalance.participants.ally.conditions).toHaveLength(2);
  });
});
