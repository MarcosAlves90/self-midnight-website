import { describe, expect, it, vi } from "vitest";
import { executeGrabFromSheets } from "./execute-grab-from-sheets";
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
