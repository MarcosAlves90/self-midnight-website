import { applySessionEvent } from "@/modules/session-state";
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

it("does not give ordinary Grab the unarmed specialty, but uses it on the Fast Grab strike", () => {
  const f = disarmFixture();
  const actor = {
    ...f.actor,
    skills: [
      {
        id: "unarmed",
        name: "Desarmado",
        attribute: "LUT",
        parentId: "COMBATE_CORPO_A_CORPO",
        specialization: "Desarmado",
        value: 6,
      },
    ],
    advantages: [{ id: "fast", advantageId: "agarrar_rapido", ranks: 1 }],
  };
  const ordinary = vi.fn(() => 3);
  expect(
    executeGrabFromSheets(
      f.encounter,
      f.session,
      input,
      actor,
      f.holder,
      ordinary,
    ).outcome,
  ).toBe("missed");
  expect(ordinary).toHaveBeenCalledTimes(1);
  const dice = vi
    .fn()
    .mockReturnValueOnce(3)
    .mockReturnValueOnce(19)
    .mockReturnValueOnce(11);
  expect(
    executeGrabFromSheets(
      f.encounter,
      f.session,
      { ...input, kind: "fast-grab" },
      actor,
      f.holder,
      dice,
    ).outcome,
  ).toBe("holding");
  expect(dice).toHaveBeenCalledTimes(3);
});

it("counts weakened Fighting once for the actual Grab attack check", () => {
  const f = disarmFixture();
  const weakened = applySessionEvent(f.session, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "weakened-fighting",
      participantId: "actor",
      traitId: "LUT",
      points: 2,
      maximum: 5,
    },
  }).state;
  const dice = vi.fn().mockReturnValueOnce(5).mockReturnValueOnce(11);
  expect(
    executeGrabFromSheets(f.encounter, weakened, input, f.actor, f.holder, dice)
      .outcome,
  ).toBe("holding");
  expect(dice).toHaveBeenCalledTimes(2);
});
