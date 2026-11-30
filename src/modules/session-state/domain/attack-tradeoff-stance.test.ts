import { describe, expect, it } from "vitest";
import { projectCharacterDefenses } from "../../character-defense";
import { applySessionEvent, createSessionState } from "./session-state";
import {
  expireIncomingAttackTradeoffStance,
  getAttackTradeoffStance,
  storeAttackTradeoffStance,
} from "./attack-tradeoff-stance";

describe("the persisted active defense tradeoff", () => {
  it("survives turn-to-turn persistence but expires only for the incoming owner", () => {
    const setup = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero",
      kind: "character",
    }).state;
    const stance = { maneuver: "defensive", amount: 2 } as const;
    const applied = storeAttackTradeoffStance(setup, "hero", stance);
    expect(storeAttackTradeoffStance(applied, "hero", stance)).toBe(applied);
    expect(() =>
      storeAttackTradeoffStance(applied, "hero", {
        maneuver: "all-out",
        amount: 2,
      }),
    ).toThrow();
    const restored: typeof applied = JSON.parse(JSON.stringify(applied));
    expect(expireIncomingAttackTradeoffStance(restored, "other")).toBe(
      restored,
    );
    expect(getAttackTradeoffStance(restored, "hero")).toEqual(stance);
    expect(
      getAttackTradeoffStance(
        expireIncomingAttackTradeoffStance(restored, "hero"),
        "hero",
      ),
    ).toBeUndefined();
    expect(getAttackTradeoffStance(restored, "hero")).toEqual(stance);
  });

  it("changes only Parry and Dodge, and still yields to Vulnerable and Defenseless", () => {
    const setup = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: "hero",
      kind: "character",
    }).state;
    const session = storeAttackTradeoffStance(setup, "hero", {
      maneuver: "all-out",
      amount: 2,
    });
    const input = {
      session,
      participantId: "hero",
      attributes: [
        { id: "AGI", value: 6 },
        { id: "LUT", value: 8 },
        { id: "VIG", value: 4 },
      ],
    };
    const projection = projectCharacterDefenses(input);
    expect([
      projection.esquiva.total,
      projection.aparar.total,
      projection.resistencia.total,
    ]).toEqual([4, 6, 4]);
    expect(
      projectCharacterDefenses({ ...input, encounterVulnerable: true }).esquiva
        .total,
    ).toBe(2);
    expect(
      projectCharacterDefenses({ ...input, encounterDefenseless: true }).aparar
        .total,
    ).toBe(0);
  });
});
