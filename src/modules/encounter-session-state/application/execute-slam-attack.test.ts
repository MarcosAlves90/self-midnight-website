import { expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import type { Power } from "@/modules/powers";
import { executeSlamAttack } from "./execute-slam-attack";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const base = { type: "slam-attack", participantId: "actor", targetId: "holder", expectedVersion: 4,
  destination: { x: 15, y: 0 }, movementMode: "ground" } as const;
function fixture() {
  const result = disarmFixture();
  result.encounter.participants.holder.position = { x: 20, y: 0 };
  result.actor.attributes = result.actor.attributes.map((row) => row.id === "FOR" ? { ...row, value: 3 } : row);
  return result;
}

it("resolves normal Charge movement and attack, followed by a separate recoil resistance on hit", () => {
  const { actor, holder, encounter, session } = fixture();
  const dice = vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(16).mockReturnValueOnce(1);
  const result = executeSlamAttack(encounter, session, 4, base, actor, holder, dice);
  expect(result.receipt).toMatchObject({ outcome: "hit", rank: 4, selfImpactRank: 2,
    priorFullMove: false, recoil: { outcome: "failed", difficulty: 17 } });
  expect(result.encounter.participants.actor.position).toEqual(base.destination);
  expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
  expect(dice).toHaveBeenCalledTimes(3);
  expect(result.session.participants.actor.temporaryModifiers).toContainEqual(expect.objectContaining({ value: -1 }));
});

it("does not generate recoil on a miss, or for the attacker's explicitly purchased immunity", () => {
  const { actor, holder, encounter, session } = fixture();
  const miss = vi.fn(() => 1);
  expect(executeSlamAttack(encounter, session, 4, base, actor, holder, miss).receipt).toMatchObject({ outcome: "miss" });
  expect(miss).toHaveBeenCalledTimes(1);
  const shield: Power = { id: "inertial", name: "Amortecimento próprio", rank: 2, modifiers: [], descriptors: [],
    effects: EFFECTS.filter(({ id }) => id === "imunidade"), effectOptions: { imunidade: { immunityProfile: "own-slam" } } };
  const protectedDice = vi.fn().mockReturnValueOnce(19).mockReturnValueOnce(16);
  const result = executeSlamAttack(encounter, session, 4, base, { ...actor, powers: [shield] }, holder, protectedDice);
  expect(result.receipt.recoil).toEqual({ outcome: "immune" });
  expect(protectedDice).toHaveBeenCalledTimes(2);
});

it("recognizes only a verified full movement in the same turn, not raw map relocation", () => {
  const { actor, holder, encounter, session } = fixture();
  const rolls = () => 19;
  const ready = { ...encounter, actionsByParticipant: { ...encounter.actionsByParticipant,
    actor: { standard: 1 as const, move: 0 as const, free: 1 as const } },
    roundMovement: { round: 1, milliFeetById: { actor: 33000 } },
  };
  const noProvenance = executeSlamAttack(ready, session, 4, base, actor, holder, rolls);
  expect(noProvenance.receipt).toMatchObject({ rank: 4, priorFullMove: false });
  const verified = { ...ready, verifiedMovementByParticipant: { actor: { mode: "ground", round: 1, fullSpeed: true, destination: { x: 0, y: 0 } } } };
  expect(executeSlamAttack(verified, session, 4, base, actor, holder, rolls).receipt)
    .toMatchObject({ rank: 5, priorFullMove: true });
  const repositioned = { ...verified, participants: { ...verified.participants,
    actor: { ...verified.participants.actor, position: { x: 5, y: 0 } },
  } };
  expect(executeSlamAttack(repositioned, session, 4, base, actor, holder, rolls).receipt)
    .toMatchObject({ rank: 4, priorFullMove: false });
});

it("does not spend the action or roll when the target, destination, or version is not eligible", () => {
  const { actor, holder, encounter, session } = fixture();
  const dice = vi.fn();
  expect(() => executeSlamAttack(encounter, session, 5, base, actor, holder, dice)).toThrow(/versão/);
  expect(() => executeSlamAttack(encounter, session, 4, { ...base, destination: { x: 15, y: 2 } }, actor, holder, dice))
    .toThrow(/reta/);
  expect(() => executeSlamAttack(encounter, session, 4, base, actor, { ...holder, userId: "stranger" }, dice)).toThrow(/vinculadas/);
  expect(dice).not.toHaveBeenCalled();
  expect(encounter.actionsByParticipant.actor.standard).toBe(1);
});
