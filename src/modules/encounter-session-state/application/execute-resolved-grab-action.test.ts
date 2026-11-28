import { describe, expect, it, vi } from "vitest";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import {
  projectEncounterGrabMovement,
  findEncounterGrabHold,
} from "@/modules/encounter-state/domain/grab-maneuver";
import { executeResolvedGrabAction } from "./execute-resolved-grab-action";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const action = {
  kind: "grab",
  actorId: "actor",
  targetId: "holder",
  attackHit: () => true,
  rank: 6,
  strength: 1,
  dodge: 2,
  improvedGrab: false,
  improvedHold: false,
} as const;
const advance = (encounter: ReturnType<typeof disarmFixture>["encounter"]) =>
  applyEncounterEvent(encounter, { type: "advance-turn" }).state;

describe("resolved grab action economy", () => {
  it("spends a standard action, and does not roll resistance on a miss", () => {
    const { encounter, session } = disarmFixture();
    const roll = vi.fn(() => 1);
    const result = executeResolvedGrabAction(
      encounter,
      session,
      { ...action, attackHit: () => false },
      roll,
    );
    expect(result.outcome).toBe("missed");
    expect(result.encounter.actionsByParticipant.actor.standard).toBe(0);
    expect(roll).not.toHaveBeenCalled();
    expect(findEncounterGrabHold(result.encounter, "actor")).toBeUndefined();
  });

  it("uses a move action to escape a specific holder; Improved Hold penalizes it by five", () => {
    const { encounter, session } = disarmFixture();
    const initial = executeResolvedGrabAction(
      encounter,
      session,
      { ...action, improvedHold: true },
      () => 13,
    );
    expect(initial.outcome).toBe("holding");
    let turn = initial.encounter;
    while (turn.activeParticipantId !== "holder") turn = advance(turn);
    const escape = {
      kind: "escape",
      actorId: "holder",
      holderId: "actor",
      skill: "athletics",
      skillBonus: 5,
    } as const;
    const failed = executeResolvedGrabAction(turn, session, escape, () => 15);
    expect(failed.outcome).toBe("stayed");
    expect(failed.encounter.actionsByParticipant.holder.move).toBe(0);
    expect(findEncounterGrabHold(failed.encounter, "actor")).toBeDefined();
    expect(() =>
      executeResolvedGrabAction(failed.encounter, session, escape, () => 16),
    ).toThrow(/move action/);
    const success = executeResolvedGrabAction(turn, session, escape, () => 16);
    expect(success.outcome).toBe("escaped");
    expect(findEncounterGrabHold(success.encounter, "actor")).toBeUndefined();
    expect(session.participants.holder.conditions).toEqual([]);
  });

  it("maintains or releases for free and refuses when it is not the holder's turn", () => {
    const { encounter, session } = disarmFixture();
    const held = executeResolvedGrabAction(
      encounter,
      session,
      action,
      () => 13,
    ).encounter;
    expect(() =>
      executeResolvedGrabAction(
        held,
        session,
        { kind: "maintain", actorId: "actor" },
        () => 1,
      ),
    ).toThrow();
    let turn = advance(held);
    expect(() =>
      executeResolvedGrabAction(
        turn,
        session,
        { kind: "release", actorId: "actor" },
        () => 1,
      ),
    ).toThrow();
    while (turn.activeParticipantId !== "actor") turn = advance(turn);
    const maintained = executeResolvedGrabAction(
      turn,
      session,
      { kind: "maintain", actorId: "actor" },
      () => 1,
    );
    expect(maintained.encounter.actionsByParticipant.actor).toEqual(
      turn.actionsByParticipant.actor,
    );
    expect(
      findEncounterGrabHold(maintained.encounter, "actor")?.maintainedRound,
    ).toBe(turn.round);
    const released = executeResolvedGrabAction(
      maintained.encounter,
      session,
      { kind: "release", actorId: "actor" },
      () => 1,
    );
    expect(released.outcome).toBe("released");
    expect(findEncounterGrabHold(released.encounter, "actor")).toBeUndefined();
  });

  it("moves both participants together on a failed resistance or holds the mover still", () => {
    const { encounter, session } = disarmFixture();
    const held = executeResolvedGrabAction(
      encounter,
      session,
      action,
      () => 13,
    ).encounter;
    const move = {
      kind: "drag",
      actorId: "actor",
      destination: { x: 12, y: 0 },
      holderStrength: 6,
      targetStrength: 2,
    } as const;
    expect(() =>
      executeResolvedGrabAction(
        held,
        session,
        { ...move, destination: { x: 16, y: 0 } },
        () => 1,
      ),
    ).toThrow(/15 pés/);
    const success = executeResolvedGrabAction(held, session, move, () => 1);
    expect(success.outcome).toBe("dragged");
    expect(success.encounter.participants.actor.position).toEqual({
      x: 12,
      y: 0,
    });
    expect(success.encounter.participants.holder.position).toEqual({
      x: 15,
      y: 4,
    });
    const resisted = executeResolvedGrabAction(held, session, move, () => 20);
    expect(resisted.outcome).toBe("drag-resisted");
    expect(resisted.encounter.participants.actor.position).toEqual({
      x: 0,
      y: 0,
    });
    expect(
      projectEncounterGrabMovement(resisted.encounter, session, "actor"),
    ).toBe("immobile");
    const { encounter: released } = executeResolvedGrabAction(
      resisted.encounter,
      session,
      { kind: "release", actorId: "actor" },
      () => 1,
    );
    expect(projectEncounterGrabMovement(released, session, "actor")).toBe(
      "normal",
    );
  });

  it("takes the optional retreat only on a successful escape and rejects an out-of-range destination before rolling", () => {
    const { encounter, session } = disarmFixture();
    const held = executeResolvedGrabAction(
      encounter,
      session,
      action,
      () => 13,
    ).encounter;
    const turn = advance(held);
    expect(projectEncounterGrabMovement(turn, session, "holder")).toBe(
      "immobile",
    );
    const escape = {
      kind: "escape",
      actorId: "holder",
      holderId: "actor",
      skill: "athletics",
      skillBonus: 7,
      destination: { x: 12, y: 4 },
    } as const;
    const dice = vi.fn();
    expect(() =>
      executeResolvedGrabAction(
        turn,
        session,
        { ...escape, destination: { x: 20, y: 4 } },
        dice,
      ),
    ).toThrow(/15 pés/);
    expect(dice).not.toHaveBeenCalled();
    const fasterEscape = executeResolvedGrabAction(
      turn, session,
      { ...escape, groundMovementRank: 3, destination: { x: 123, y: 4 } },
      () => 20,
    );
    expect(fasterEscape.encounter.participants.holder.position).toEqual({ x: 123, y: 4 });
    expect(() => executeResolvedGrabAction(
      turn, session,
      { ...escape, groundMovementRank: 3, destination: { x: 124, y: 4 } },
      dice,
    )).toThrow(/120/);
    expect(dice).not.toHaveBeenCalled();
    const failed = executeResolvedGrabAction(turn, session, escape, () => 1);
    const success = executeResolvedGrabAction(turn, session, escape, () => 20);
    expect(failed.encounter.participants.holder.position).toEqual({
      x: 3,
      y: 4,
    });
    expect(success.encounter.participants.holder.position).toEqual({
      x: 12,
      y: 4,
    });
    expect(success.encounter.actionsByParticipant.holder.move).toBe(0);
  });

  it("ends a hold when the holder is unable to take physical free actions", () => {
    const { encounter, session } = disarmFixture();
    const held = executeResolvedGrabAction(
      encounter,
      session,
      action,
      () => 13,
    ).encounter;
    const stunned = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "stunned",
        participantId: "actor",
        conditionId: "atordoado",
        label: "Atordoado",
        components: ["action"],
      },
    }).state;
    const next = applyEncounterEvent(
      held,
      { type: "advance-turn" },
      stunned,
    ).state;
    expect(findEncounterGrabHold(next, "actor")).toBeUndefined();
  });
});
