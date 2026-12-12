import { grantEncounterSetUpFeints, isVulnerableToFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import { describe, expect, it, vi } from "vitest";
import { applyEncounterEvent, type EncounterState } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import type { Power } from "@/modules/powers";
import { executeCharacterDamageAttack } from "./execute-character-damage-attack";
import { finishInterposeWindow } from "./interpose-damage";
import { executeTakedown, listTakedownTargetIds } from "./execute-takedown";
import { disarmCharacter, disarmFixture } from "./unarmed-disarm.test-fixture";

function fixture(ranks: 1 | 2) {
  const f = disarmFixture();
  const extra = [
    { id: "second", x: 7, y: 4 }, { id: "distant", x: 25, y: 0 }, { id: "farthest", x: 55, y: 0 },
  ];
  let session = f.session;
  let state: EncounterState = { ...f.encounter, participants: { ...f.encounter.participants }, initiativeOrder: [
    ...f.encounter.initiativeOrder, ...extra.map(({ id }) => id),
  ] };
  for (const { id, x, y } of extra) {
    state = { ...state, participants: { ...state.participants,
      [id]: { id, userId: id, label: id, characterId: `char-${id}`, initiative: 0, position: { x, y } },
    }, actionsByParticipant: { ...state.actionsByParticipant, [id]: { standard: 1, move: 1, free: 1 } } };
    session = applySessionEvent(session, { type: "register-participant", participantId: id, kind: "character" }).state;
  }
  for (const id of ["holder", ...extra.map(({ id }) => id)]) {
    state = applyEncounterEvent(state, { type: "set-minion-category", participantId: id, minion: true, expectedVersion: 3 }).state;
  }
  const power: Power = {
    id: "blast", name: "Rajada", rank: 5, descriptors: [], modifiers: [],
    effects: [{ id: "dano", name: "Dano", baseCost: 1, description: "", category: "ataque",
      action: "padrao", duration: "instantaneo", range: "distancia" }],
  };
  const actor = { ...f.actor, powers: [power], advantages: [{ id: "td", advantageId: "derrubada", ranks }] };
  return { state, actor, session, victim: f.holder };
}
const roll = (...values: number[]) => vi.fn(() => {
  const value = values.shift();
  if (value === undefined) throw new Error("Unexpected extra d20");
  return value;
});

describe("Takedown (Deluxe p. 140)", () => {
  it("opens from a real failed minion Damage resistance, preserving the rolled degree but applying Incapacitado", () => {
    const { state, session, victim, actor } = fixture(1);
    const initial = executeCharacterDamageAttack(state, session, {
      actorId: "actor", targetId: "holder", powerId: "blast", effectId: "dano",
      actorCharacter: actor, targetCharacter: victim, redirectSourceVersion: 3,
    }, roll(16, 19));
    expect(initial.summary.resistance?.degree).toBe(-1);
    expect(initial.session.participants.holder.conditions.some(({ conditionId }) => conditionId === "incapacitado")).toBe(true);
    expect(initial.encounter.takedownWindow).toMatchObject({
      allowedVersion: 4, priorTargetId: "holder", ranks: 1,
    });
    expect(listTakedownTargetIds(initial.encounter, initial.session, "actor", 4)).toEqual(["second"]);
    expect(() => executeTakedown(initial.encounter, initial.session, {
      actorId: "actor", targetId: "distant", expectedVersion: 4,
    }, actor, disarmCharacter("distant", 0, 0), roll())).toThrow(/elegível/);
    const observeOwnAttackFace = vi.fn();
    const extra = executeTakedown(initial.encounter, initial.session, {
      actorId: "actor", targetId: "second", expectedVersion: 4,
    }, actor, disarmCharacter("second", 0, 0), roll(15, 19), undefined, observeOwnAttackFace);
    expect(observeOwnAttackFace.mock.calls).toEqual([[15]]);
    expect(extra.encounter.lastTakedown).toMatchObject({ targetId: "second", incapacitated: true });
    expect(extra.encounter.takedownWindow).toBeUndefined();
    expect(extra.encounter.actionsByParticipant).toEqual(initial.encounter.actionsByParticipant);
    expect(() => executeTakedown(extra.encounter, extra.session, {
      actorId: "actor", targetId: "second", expectedVersion: 4,
    }, actor, disarmCharacter("second", 0, 0), roll())).toThrow(/disponível/);
  });

  it("holds a Takedown source hit first, then stages the sequence only on the settled Minion", () => {
    const { state, session, victim, actor } = fixture(1);
    const configured = { ...state, interposeAllies: [
      { interposerId: "second", allyId: "holder", movementFeet: 15 },
    ] };
    const firstDie = roll(16);
    const initial = executeCharacterDamageAttack(configured, session, {
      actorId: "actor", targetId: "holder", powerId: "blast", effectId: "dano",
      actorCharacter: actor, targetCharacter: victim, redirectSourceVersion: 3,
    }, firstDie, { id: "4", eligibleIds: ["second"] });
    expect(initial.encounter.takedownWindow).toBeUndefined();
    expect(initial.encounter.interposeWindow?.continuations?.takedown?.ranks).toBe(1);
    expect(initial.session.participants.holder.conditions).toEqual([]);
    expect(firstDie).toHaveBeenCalledTimes(1);
    const save = roll(19);
    const resolved = finishInterposeWindow(initial.encounter, initial.session,
      { command: "finish", version: 4, windowId: "4" }, victim, save);
    expect(resolved.encounter.takedownWindow).toMatchObject({ priorTargetId: "holder", allowedVersion: 5 });
    expect(resolved.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("uses the bonus snapshot but consumes only the new target's directional defense benefit even on a miss", () => {
    const { state, session, victim, actor } = fixture(1);
    const initial = executeCharacterDamageAttack(state, session, {
      actorId: "actor", targetId: "holder", powerId: "blast", effectId: "dano",
      actorCharacter: actor, targetCharacter: victim, redirectSourceVersion: 3,
    }, roll(16, 19));
    let withGrants = grantEncounterSetUpFeints(initial.encounter, "farthest", "second", ["actor", "distant"], 2);
    withGrants = grantEncounterSetUpFeints(withGrants, "second", "distant", ["actor"], 2);
    withGrants = { ...withGrants, participants: { ...withGrants.participants,
      actor: { ...withGrants.participants.actor, feintManeuver: { targetId: "farthest", expiresAfterRound: 2 } },
    } };
    const target = { ...disarmCharacter("second", 0, 0), defenses: {
      esquiva: 8, aparar: 0, fortitude: 0, resistencia: 0, vontade: 0,
    } };
    for (const d20 of [15, 1]) {
      const rolled = d20 === 15 ? roll(d20, 19) : roll(d20);
      const result = executeTakedown(withGrants, initial.session, {
        actorId: "actor", targetId: "second", expectedVersion: 4,
      }, actor, target, rolled);
      expect(result.encounter.lastTakedown?.outcome).toBe(d20 === 15 ? "hit" : "miss");
      expect(isVulnerableToFeint(result.encounter, "actor", "second")).toBe(false);
      expect(isVulnerableToFeint(result.encounter, "distant", "second")).toBe(true);
      expect(isVulnerableToFeint(result.encounter, "actor", "distant")).toBe(true);
      expect(result.encounter.participants.actor.feintManeuver?.targetId).toBe("farthest");
    }
  });

  it("reduces rank-two movement by all recorded movement this round, and does not reset after an extra attack", () => {
    const { state, session, actor } = fixture(2);
    const strike: EncounterState["takedownWindow"] = {
      actorId: "actor", priorTargetId: "holder", priorPosition: { x: 3, y: 4 }, ranks: 2,
      allowedVersion: 4, round: 1, attackModifier: 6, damageRank: 5, criticalThreatMinimum: 20,
      penetratingRank: 0, incurable: false, powerId: "blast", descriptors: [], range: { range: "close", rank: 5 },
    };
    const scene: EncounterState = { ...state, takedownWindow: strike, roundMovement: {
      round: 1, milliFeetById: { actor: 15_000 },
    } };
    const dice = roll();
    const command = {
      actorId: "actor", targetId: "distant", expectedVersion: 4, destination: { x: 20, y: 0 },
    };
    const far = disarmCharacter("distant", 0, 0);
    expect(() => executeTakedown(scene, session, command, actor, far, dice)).toThrow(/total da rodada/);
    expect(dice).not.toHaveBeenCalled();
    const result = executeTakedown({ ...scene, roundMovement: { round: 1, milliFeetById: { actor: 10_000 } } },
      session, command, actor, far, roll(16, 19));
    expect(result.encounter.roundMovement?.milliFeetById.actor).toBe(30_000);
    expect(result.encounter.participants.actor.position).toEqual({ x: 20, y: 0 });
    expect(result.encounter.takedownWindow?.allowedVersion).toBe(5);
    expect(() => executeTakedown(result.encounter, result.session, {
      actorId: "actor", targetId: "farthest", expectedVersion: 5, destination: { x: 50, y: 0 },
    }, actor, disarmCharacter("farthest", 0, 0), dice)).toThrow(/total da rodada/);
    expect(dice).not.toHaveBeenCalled();
  });

  it("does not upgrade an ordinary character's Damage and closes a bonus chain on any miss", () => {
    const { state, actor, session, victim } = fixture(1);
    const run = (scene: EncounterState) => executeCharacterDamageAttack(scene, session, {
      actorId: "actor", targetId: "holder", powerId: "blast", effectId: "dano",
      actorCharacter: actor, targetCharacter: victim, redirectSourceVersion: 3,
    }, roll(15, 19));
    expect(run({ ...state, minionParticipantIds: [] }).encounter.takedownWindow).toBeUndefined();
    const committed = run(state);
    const missed = executeTakedown(committed.encounter, committed.session, {
      actorId: "actor", targetId: "second", expectedVersion: 4,
    }, actor, disarmCharacter("second", 0, 0), roll(1));
    expect(missed.encounter.lastTakedown).toMatchObject({ outcome: "miss", incapacitated: false });
    expect(missed.encounter.takedownWindow).toBeUndefined();
  });
});
