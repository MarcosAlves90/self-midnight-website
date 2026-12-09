import { describe, expect, it, vi } from "vitest";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { changeEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import { resolveGrabCommandState } from "./execute-grab-from-sheets";
import { getDamageResistancePenalty } from "./execute-character-damage-attack";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const input = { kind: "damage", actorId: "actor", expectedVersion: 3 } as const;

describe("Strength Damage from a hold (Handbook p. 248)", () => {
  it("requires a maintained hold on a later turn, then rolls Toughness once and applies real Damage", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    let held = changeEncounterGrabHold(encounter, "actor", {
      targetId: "holder",
      rank: 4,
      degree: 1,
      startedRound: 1,
      maintainedRound: 1,
      improvedGrab: false,
      improvedHold: false,
    });
    const dice = vi.fn(() => 2);
    expect(() =>
      resolveGrabCommandState(held, session, input, actor, holder, dice),
    ).toThrow(/turno posterior/);
    for (const _ of encounter.initiativeOrder.filter((id) => encounter.participants[id].kind !== "object"))
      held = applyEncounterEvent(held, { type: "advance-turn" }).state;
    expect(() =>
      resolveGrabCommandState(held, session, input, actor, holder, dice),
    ).toThrow(/Mantenha/);
    expect(dice).not.toHaveBeenCalled();
    const hold = held.participants.actor.grabHold!;
    const maintained = changeEncounterGrabHold(held, "actor", {
      ...hold,
      maintainedRound: held.round,
    });
    const resolved = resolveGrabCommandState(
      maintained,
      session,
      input,
      actor,
      holder,
      dice,
    );
    expect(resolved.state.lastGrab).toMatchObject({
      outcome: "grab-damage-applied",
      participantId: "holder",
    });
    expect(resolved.state.actionsByParticipant.actor.standard).toBe(0);
    expect(
      getDamageResistancePenalty(resolved.session.participants.holder),
    ).toBe(-1);
    expect(resolved.session.participants.holder.conditions).not.toEqual(
      session.participants.holder.conditions,
    );
    expect(dice).toHaveBeenCalledTimes(1);
  });
});
