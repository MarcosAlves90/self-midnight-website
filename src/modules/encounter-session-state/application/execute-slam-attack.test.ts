import { expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { createMaintainedMovementOptions } from "@/modules/power-uses/domain/maintained-movement";
import { executeTerrainMovement } from "./execute-terrain-movement";
import { applyEncounterEvent } from "@/modules/encounter-state";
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
  const mark = applyEncounterEvent(verified, {
    type: "set-position", participantId: "actor", position: { x: 0, y: 0 },
  }).state;
  expect(mark.verifiedMovementByParticipant).toEqual(verified.verifiedMovementByParticipant);
  const moved = applyEncounterEvent(mark, {
    type: "set-position", participantId: "actor", position: { x: 5, y: 0 },
  }).state;
  expect(moved.verifiedMovementByParticipant).toBeUndefined();
  const returned = applyEncounterEvent(moved, {
    type: "set-position", participantId: "actor", position: { x: 0, y: 0 },
  }).state;
  expect(executeSlamAttack(returned, session, 4, base, actor, holder, rolls).receipt)
    .toMatchObject({ rank: 4, priorFullMove: false });
  expect(applyEncounterEvent(mark, { type: "advance-turn" }, session).state.verifiedMovementByParticipant)
    .toBeUndefined();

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

it("derives momentum from native full movement and does not resurrect it through a persisted round trip", () => {
  const { actor, holder, encounter, session } = fixture();
  const power: Power = { id: "speed", name: "Velocidade", rank: 1, modifiers: [], descriptors: [],
    effects: EFFECTS.filter(({ id }) => id === "velocidade") };
  const sheet = { ...actor, powers: [power] };
  const running = { ...session, participants: { ...session.participants, actor: {
    ...session.participants.actor, movementEffects: [{
      ...createMaintainedMovementOptions([power])[0], status: "active" as const, maintainedRound: 1,
    }],
  } } };
  const positioned = applyEncounterEvent(encounter, {
    type: "set-position", participantId: "holder", position: { x: 80, y: 0 },
  }).state;
  const terrain = applyEncounterEvent(positioned, { type: "add-confirmed-movement-zone", zone: {
    id: "ground", medium: "open-ground", min: { x: 0, y: -5 }, max: { x: 90, y: 5 },
  } }).state;
  const moved = executeTerrainMovement(terrain, running, 4, {
    type: "terrain-movement", participantId: "actor", powerId: power.id, expectedVersion: 4, destination: { x: 60, y: 0 },
  }, sheet);
  const snapshot = (value: typeof moved) => JSON.parse(JSON.stringify(value)) as typeof moved;
  const attack = { ...base, expectedVersion: 5, destination: { x: 75, y: 0 } };
  expect(executeSlamAttack(snapshot(moved), running, 5, attack, sheet, holder, () => 19).receipt)
    .toMatchObject({ rank: 5, priorFullMove: true });
  const movedAway = applyEncounterEvent(snapshot(moved), { type: "set-position", participantId: "actor", position: { x: 54, y: 0 } }).state;
  const returned = applyEncounterEvent(snapshot(movedAway), { type: "set-position", participantId: "actor", position: { x: 60, y: 0 } }).state;
  expect(executeSlamAttack(snapshot(returned), running, 5, attack, sheet, holder, () => 19).receipt)
    .toMatchObject({ rank: 4, priorFullMove: false });
});
