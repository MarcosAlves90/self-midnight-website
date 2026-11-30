import { expect, it, vi } from "vitest";
import { applySessionEvent } from "@/modules/session-state";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { executeFinishingAttack } from "./execute-finishing-attack";

const command = { type: "finishing-attack", participantId: "actor", targetId: "holder",
  expectedVersion: 4, resolution: "routine" } as const;
function ready() {
  const outcome = disarmFixture();
  outcome.actor.attributes = outcome.actor.attributes.map((row) => row.id === "FOR" ? { ...row, value: 3 } : row);
  const session = applySessionEvent(outcome.session, { type: "apply-condition", condition: {
    id: "bound-by-other", participantId: "holder", conditionId: "bound", label: "Amarrado", components: ["condition"],
  } }).state;
  return { ...outcome, session };
}

it("uses the native routine attack and rolls only Toughness against a verified close Defenseless target", () => {
  const { encounter, original, session, actor, holder } = { ...ready(), original: disarmFixture().session };
  const dice = vi.fn(() => 19);
  const result = executeFinishingAttack(encounter, session, 4, command, actor, holder, dice);
  expect(result.receipt).toMatchObject({ outcome: "hit", resolution: "routine", critical: false, defeated: false });
  expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  expect(dice).toHaveBeenCalledTimes(1);
  expect(() => executeFinishingAttack(encounter, original, 4, command, actor, holder, dice)).toThrow(/indefeso/);
  expect(dice).toHaveBeenCalledTimes(1);
});

it("treats a rolled hit as critical; only explicit lethal intent and three failed degrees finish the character", () => {
  const { encounter, session, actor, holder } = ready();
  const rolled = executeFinishingAttack(encounter, session, 4, { ...command, resolution: "rolled" }, actor, holder,
    vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(1));
  expect(rolled.receipt).toMatchObject({ outcome: "hit", critical: true, defeated: false });
  const lethal = { ...command, resolution: "lethal" } as const;
  const survived = executeFinishingAttack(encounter, session, 4, lethal, actor, holder,
    vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(20));
  expect(survived.receipt.defeated).toBe(false);
  const lost = executeFinishingAttack(encounter, session, 4, lethal, actor, holder,
    vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(1));
  expect(lost.receipt).toMatchObject({ outcome: "hit", critical: true, defeated: true });
  expect(lost.session.participants.holder.conditions).toContainEqual(expect.objectContaining({
    conditionId: "morto", effectSource: "scene-finishing",
  }));
  expect(lost.session.participants.holder.conditions.some(({ id }) => id === "bound-by-other")).toBe(true);
});

it("does not roll or spend for a distant target or a stale version", () => {
  const { encounter, session, actor, holder } = ready();
  encounter.participants.holder.position = { x: 50, y: 0 };
  const dice = vi.fn();
  expect(() => executeFinishingAttack(encounter, session, 4, command, actor, holder, dice)).toThrow();
  expect(() => executeFinishingAttack(encounter, session, 5, command, actor, holder, dice)).toThrow(/turno/);
  expect(dice).not.toHaveBeenCalled();
  expect(encounter.actionsByParticipant.actor.standard).toBe(1);
});
