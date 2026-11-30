import { describe, expect, it, vi } from "vitest";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { applySessionEvent, createSessionState, getSessionActionRestriction } from "@/modules/session-state";
import { disarmCharacter } from "./unarmed-disarm.test-fixture";
import { advanceEncounterTurn } from "../domain/advance-encounter-turn";
import { executeFascinate, getActiveFascinateTargets, type FascinateCommand } from "./execute-fascinate";

const start = {
  type: "fascinate", operation: "start", participantId: "performer", expectedVersion: 3,
  targetIds: ["one", "two"], noImmediateDanger: true, skill: { skillId: "ENGANACAO" },
} satisfies FascinateCommand;
const maintain = {
  type: "fascinate", operation: "maintain", participantId: "performer", expectedVersion: 4, noImmediateDanger: true,
} satisfies FascinateCommand;

function setup() {
  let encounter = createEncounterState("performance");
  let session = createSessionState();
  ["performer", "one", "two"].forEach((id, index) => {
    encounter = applyEncounterEvent(encounter, { type: "add-participant", participant: {
      id, userId: id, characterId: `char-${id}`, initiative: 20 - index, label: id,
    } }).state;
    session = applySessionEvent(session, { type: "register-participant", participantId: id, kind: "character" }).state;
  });
  return {
    encounter: applyEncounterEvent(encounter, { type: "start-encounter" }).state, session,
    actor: { ...disarmCharacter("performer", 0, 0), advantages: [{
      id: "fascinate", advantageId: "fascinar", ranks: 1, fascinateSkillIds: ["ENGANACAO"],
    }] },
    others: new Map(["one", "two"].map((id) => [id, disarmCharacter(id, 0, 0)])),
  };
}

describe("Fascinate (Deluxe p. 136)", () => {
  it("takes one standard action and shares one performance roll across the whole audience", () => {
    const f = setup();
    const roll = vi.fn().mockReturnValueOnce(12).mockReturnValueOnce(5).mockReturnValueOnce(17);
    const result = executeFascinate(f.encounter, f.session, start, f.actor, f.others, roll);
    expect(roll).toHaveBeenCalledTimes(3);
    expect(result.encounter.actionsByParticipant.performer.standard).toBe(0);
    expect(result.encounter.lastFascinate?.targets).toEqual([
      { participantId: "one", outcome: "entranced" }, { participantId: "two", outcome: "resisted" },
    ]);
    expect(getSessionActionRestriction(result.session, "one")).toBe("stunned");
    expect(getSessionActionRestriction(result.session, "two")).toBe("none");
    let next = result;
    for (let i = 0; i < 3; i++) next = advanceEncounterTurn(next.encounter, next.session);
    expect(next.encounter.activeParticipantId).toBe("performer");
    const newSave = vi.fn(() => 18);
    const resolved = executeFascinate(next.encounter, next.session, maintain, f.actor, f.others, newSave);
    expect(newSave).toHaveBeenCalledTimes(1);
    expect(getActiveFascinateTargets(resolved.encounter, resolved.session, "performer")).toEqual([]);
    expect(getSessionActionRestriction(resolved.session, "one")).toBe("none");
    const expired = advanceEncounterTurn(next.encounter, next.session);
    expect(getSessionActionRestriction(expired.session, "one")).toBe("none");
  });

  it("requires actual skill choice and stops when the GM confirms danger without rerolling or ending unrelated conditions", () => {
    const f = setup();
    const roll = vi.fn(() => 16);
    expect(() => executeFascinate(f.encounter, f.session, { ...start, skill: { skillId: "PERSUASAO" } },
      f.actor, f.others, roll)).toThrow(/comprada/);
    expect(roll).not.toHaveBeenCalled();
    const result = executeFascinate(f.encounter, f.session, start, f.actor, f.others,
      vi.fn().mockReturnValueOnce(14).mockReturnValueOnce(7).mockReturnValueOnce(7));
    const token = result.session.participants.one.conditions[0].id;
    const threatened = applySessionEvent(result.session, { type: "break-entrancement-threat",
      participantId: "one", conditionInstanceId: token }).state;
    expect(getActiveFascinateTargets(result.encounter, threatened, "performer")).toEqual(["two"]);
    const stopped = executeFascinate(result.encounter, threatened, {
      type: "fascinate", operation: "stop", participantId: "performer", expectedVersion: 4,
    }, f.actor, new Map(), roll);
    expect(getSessionActionRestriction(stopped.session, "two")).toBe("none");
    expect(stopped.encounter.lastFascinate?.outcome).toBe("stopped");
    expect(roll).not.toHaveBeenCalled();
  });
});
