import { describe, expect, it, vi } from "vitest";
import { getDamageResistancePenalty } from "./execute-character-damage-attack";
import {
  executeGrabFromSheets,
  resolveGrabCommandState,
} from "./execute-grab-from-sheets";
import { parseGrabInput } from "./parse-grab-input";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const input = {
  kind: "grab",
  actorId: "actor",
  targetId: "holder",
  expectedVersion: 3,
} as const;

describe("Agarrar uses authoritative attack and resistance facts", () => {
  it("uses the attack before resistance and reads rank from the actor's sheet", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const dice = vi.fn().mockReturnValueOnce(13).mockReturnValueOnce(11);
    const result = executeGrabFromSheets(
      encounter,
      session,
      input,
      actor,
      holder,
      dice,
    );
    expect(dice).toHaveBeenCalledTimes(2);
    expect(result.outcome).toBe("holding");
    expect(result.encounter.participants.actor.grabHold).toMatchObject({
      rank: 4,
      degree: 1,
    });
  });

  it("does not roll or spend for a foreign sheet, unavailable target, or untrusted facts", () => {
    const { encounter, session, actor, holder } = disarmFixture();
    const dice = vi.fn(() => 20);
    expect(() =>
      executeGrabFromSheets(
        encounter,
        session,
        input,
        actor,
        { ...holder, userId: "other" },
        dice,
      ),
    ).toThrow();
    expect(() =>
      executeGrabFromSheets(
        encounter,
        session,
        { ...input, targetId: "object" },
        actor,
        holder,
        dice,
      ),
    ).toThrow();
    expect(dice).not.toHaveBeenCalled();
    expect(() => parseGrabInput({ ...input, rank: 99 })).toThrow();
    expect(() => parseGrabInput({ ...input, expectedVersion: 0 })).toThrow();
    expect(() => parseGrabInput({ ...input, actorId: " actor " })).toThrow();
    expect(parseGrabInput(input)).toEqual(input);
  });
});

it("uses one standard action for an authoritative Fast Grab: attack, ordinary Damage, then hold resistance", () => {
  const { encounter, session, actor, holder } = disarmFixture();
  const dice = vi
    .fn()
    .mockReturnValueOnce(13)
    .mockReturnValueOnce(3)
    .mockReturnValueOnce(11);
  const fast = { ...input, kind: "fast-grab" } as const;
  expect(() =>
    executeGrabFromSheets(encounter, session, fast, actor, holder, dice),
  ).toThrow(/vantagem/);
  expect(dice).not.toHaveBeenCalled();
  const trained = {
    ...actor,
    advantages: [{ id: "adv-fast", advantageId: "agarrar_rapido", ranks: 1 }],
  };
  const result = resolveGrabCommandState(
    encounter,
    session,
    fast,
    trained,
    holder,
    dice,
  );
  expect(dice).toHaveBeenCalledTimes(3);
  expect(result.state.actionsByParticipant.actor).toMatchObject({
    standard: 0,
    move: 1,
  });
  expect(result.state.participants.actor.grabHold?.targetId).toBe("holder");
  expect(getDamageResistancePenalty(result.session.participants.holder)).toBe(
    -1,
  );
});

it("retains the unarmed Damage when the target resists a Fast Grab", () => {
  const { encounter, session, actor, holder } = disarmFixture();
  const dice = vi
    .fn()
    .mockReturnValueOnce(13)
    .mockReturnValueOnce(3)
    .mockReturnValueOnce(12);
  const fast = { ...input, kind: "fast-grab" } as const;
  const trained = {
    ...actor,
    advantages: [{ id: "adv-fast", advantageId: "agarrar_rapido", ranks: 1 }],
  };
  const result = resolveGrabCommandState(
    encounter,
    session,
    fast,
    trained,
    holder,
    dice,
  );
  expect(result.state.lastGrab?.outcome).toBe("resisted");
  expect(result.state.participants.actor.grabHold).toBeUndefined();
  expect(getDamageResistancePenalty(result.session.participants.holder)).toBe(
    -1,
  );
});
