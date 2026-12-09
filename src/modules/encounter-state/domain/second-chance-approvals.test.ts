import { expect, it } from "vitest";
import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import { assertEncounterEventAuthorized } from "../application/encounter-event-policy";
import { getEncounterSecondChanceApprovals, setEncounterSecondChanceApproval } from "./second-chance-approvals";

const focus = { kind: "maneuver", maneuver: "trip" } as const;

it("only permits the encounter GM and binds the approval to the exact purchased sheet", () => {
  const { encounter, actor, holder } = disarmFixture();
  const event = { type: "approve-second-chance-focus", participantId: "actor",
    expectedVersion: 3, focus, approved: true } as const;
  const commandContext = { adminId: "gm", participantUserIds: ["actor", "holder"], state: encounter, event };
  expect(() => assertEncounterEventAuthorized({ ...commandContext, actorId: "actor", isAdministrator: true })).toThrow();
  expect(() => assertEncounterEventAuthorized({ ...commandContext, actorId: "gm", isAdministrator: false })).toThrow();
  expect(() => assertEncounterEventAuthorized({ ...commandContext, actorId: "gm", isAdministrator: true })).not.toThrow();
  expect(() => setEncounterSecondChanceApproval(encounter, "actor", actor, focus, true)).toThrow(/vantagem/);
  const purchased = { ...actor, advantages: [{ id: "secondary", advantageId: "segunda_chance", ranks: 1,
    secondChanceFocuses: [focus] }] };
  const allowed = setEncounterSecondChanceApproval(encounter, "actor", purchased, focus, true);
  expect(setEncounterSecondChanceApproval(allowed, "actor", purchased, focus, true)).toBe(allowed);
  expect(getEncounterSecondChanceApprovals(allowed, "actor", actor)).toEqual([focus]);
  expect(getEncounterSecondChanceApprovals(allowed, "holder", holder)).toEqual([]);
  expect(getEncounterSecondChanceApprovals(allowed, "actor", { ...actor, id: "another-sheet" })).toEqual([]);
  const revoked = setEncounterSecondChanceApproval(allowed, "actor", actor, focus, false);
  expect(getEncounterSecondChanceApprovals(revoked, "actor", actor)).toEqual([]);
});
