import { setEncounterSecondChanceApproval } from "@/modules/encounter-state/domain/second-chance-approvals";
import { describe, expect, it, vi } from "vitest";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import { executeUnarmedDisarm } from "./execute-unarmed-disarm";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

function resolve(options?: {
  catch?: boolean;
  rolls?: number[];
  improved?: boolean;
}) {
  const { encounter, session, event, actor, holder } = disarmFixture();
  if (options?.improved)
    actor.advantages = [
      { id: "improved", advantageId: "desarme_aprimorado", ranks: 1 },
    ];
  const dice = [...(options?.rolls ?? [12, 15, 3])];
  const roll = vi.fn(() => dice.shift() ?? 18);
  const observeOwnFace = vi.fn();
  return {
    ...executeUnarmedDisarm(
      encounter,
      session,
      { ...event, catchOnSuccess: options?.catch ?? false },
      actor,
      holder,
      roll,
      false,
      observeOwnFace,
    ),
    roll,
    observeOwnFace,
  };
}

describe("unarmed disarm", () => {
  it("uses -2 and opposed unarmed Damage vs Strength and drops at the holder on success", () => {
    const r = resolve();
    expect(r.summary).toMatchObject({
      outcome: "dropped",
      attackTotal: 16,
      attackDifficulty: 10,
      opposedDamage: 19,
      opposedStrength: 5,
    });
    expect(r.encounter.participants.object.heldByParticipantId).toBeUndefined();
    expect(r.encounter.participants.object.position).toEqual({ x: 3, y: 4 });
    expect(r.encounter.actionsByParticipant.actor).toMatchObject({
      standard: 0,
      move: 1,
    });
    expect(r.roll).toHaveBeenCalledTimes(3);
    expect(r.observeOwnFace.mock.calls).toEqual([[12], [15]]);
    expect(
      applyEncounterEvent(r.encounter, { type: "advance-turn" }).state
        .lastDisarm,
    ).toEqual(r.summary);
  });
  it("can catch at the attacker's position using the optional free action", () => {
    const r = resolve({ catch: true, improved: true });
    expect(r.summary).toMatchObject({ outcome: "caught", attackTotal: 18 });
    expect(r.encounter.participants.object).toMatchObject({
      heldByParticipantId: "actor",
      position: { x: 0, y: 0 },
    });
    expect(r.encounter.actionsByParticipant.actor.move).toBe(1);
  });
  it("miss spends a standard with no opposed rolls and no change to the item", () => {
    const r = resolve({ rolls: [1] });
    expect(r.summary).toMatchObject({ outcome: "miss" });
    expect(r.summary.opposedDamage).toBeUndefined();
    expect(r.roll).toHaveBeenCalledTimes(1);
    expect(r.observeOwnFace.mock.calls).toEqual([[1]]);
    expect(r.encounter.participants.object.heldByParticipantId).toBe("holder");
    expect(r.encounter.actionsByParticipant.actor.standard).toBe(0);
  });
  it("losing opposition leaves held item unchanged, with no melee-weapon reaction", () => {
    const r = resolve({ rolls: [15, 2, 20] });
    expect(r.summary.outcome).toBe("retained");
    expect(r.roll).toHaveBeenCalledTimes(3);
    expect(r.encounter.participants.object.heldByParticipantId).toBe("holder");
  });
  it("applies physical-action restrictions and ignores unrelated weapon specialization", () => {
    const f = disarmFixture();
    f.actor.skills = [
      {
        id: "sword",
        name: "Espada",
        attribute: "LUT",
        value: 10,
        parentId: "COMBATE_CORPO_A_CORPO",
        specialization: "Espada",
      },
      {
        id: "unarmed",
        name: "Desarmado",
        attribute: "LUT",
        value: 2,
        parentId: "COMBATE_CORPO_A_CORPO",
        specialization: "Desarmado",
      },
    ];
    const dice = [12, 15, 3];
    const rolled = executeUnarmedDisarm(
      f.encounter,
      f.session,
      f.event,
      f.actor,
      f.holder,
      () => dice.shift()!,
    );
    expect(rolled.summary.attackTotal).toBe(18);

    const paralyzed = applySessionEvent(f.session, {
      type: "apply-condition",
      condition: {
        id: "paralyzed",
        participantId: "actor",
        conditionId: "paralyzed",
        label: "Paralisado",
        source: "test",
        components: ["condition"],
        duration: { kind: "rounds", remaining: 1 },
      },
    }).state;
    const roll = vi.fn(() => 20);
    expect(() =>
      executeUnarmedDisarm(
        f.encounter,
        paralyzed,
        f.event,
        f.actor,
        f.holder,
        roll,
      ),
    ).toThrow(/paralyzed|stunned/);
    expect(roll).not.toHaveBeenCalled();
  });
  it("rejects worn, out of range, spoofed owners and closed action budgets before rolling", () => {
    const f = disarmFixture();
    const roll = vi.fn(() => 10);
    const run = () =>
      executeUnarmedDisarm(
        f.encounter,
        f.session,
        f.event,
        f.actor,
        f.holder,
        roll,
      );
    const item = f.encounter.participants.object;
    Object.assign(item, { objectAttachment: "worn" });
    expect(run).toThrow(/mão/);
    Object.assign(item, { objectAttachment: "held" });
    f.encounter.participants.holder.position = { x: 6, y: 0 };
    expect(run).toThrow(/alcance/);
    f.encounter.participants.holder.position = { x: 4, y: 0 };
    f.holder.userId = "another-account";
    expect(run).toThrow(/vinculadas/);
    f.holder.userId = "holder";
    f.encounter.actionsByParticipant.actor.standard = 0;
    expect(run).toThrow();
    expect(roll).not.toHaveBeenCalled();
  });
});

it("keeps the weapon in hand when the approved defense retry beats the original attack", () => {
  const { encounter, session, event, actor, holder } = disarmFixture();
  const focus = { kind: "maneuver", maneuver: "disarm" } as const;
  const target = { ...holder, advantages: [{
    id: "focus", advantageId: "segunda_chance", ranks: 1, secondChanceFocuses: [focus],
  }] };
  const approved = setEncounterSecondChanceApproval(encounter, "holder", target, focus, true);
  const dice = [12, 15, 3, 20];
  const roll = vi.fn(() => {
    const value = dice.shift();
    if (value === undefined) throw new Error("Unexpected extra roll");
    return value;
  });
  const r = executeUnarmedDisarm(approved, session, event, actor, target, roll);
  expect(r.summary).toMatchObject({ outcome: "retained", opposedDamage: 19, opposedStrength: 22 });
  expect(r.encounter.participants.object.heldByParticipantId).toBe("holder");
  expect(roll).toHaveBeenCalledTimes(4);
});
