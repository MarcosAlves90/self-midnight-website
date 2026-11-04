import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import { executeExtraEffortPower } from "./execute-extra-effort-power";
import type { SessionState } from "../../session-state";
import type { Power } from "../../powers";
import type { ExtraEffortPowerRequest } from "./types";

const power: Power = {
  id: "power-1",
  name: "Rajada",
  effects: [
    {
      id: "damage-1",
      name: "Dano",
      baseCost: 2,
      description: "Energia concentrada.",
      category: "ataque",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
  rank: 10,
  descriptors: ["energia"],
  modifiers: [],
};

function sessionWithHero(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "record-damage",
    participantId: "hero-1",
    amount: 1,
  }).state;
}

const request: ExtraEffortPowerRequest = {
  participantId: "hero-1",
  turnKey: "round-1:hero-1",
  power,
  effectId: "damage-1",
};

describe("executeExtraEffortPower", () => {
  it("raises one non-permanent effect by one rank until the next turn", () => {
    const session = sessionWithHero();
    const beforeSession = structuredClone(session);
    const beforePower = structuredClone(power);

    const result = executeExtraEffortPower(session, request);

    expect(result.request).toBe(request);
    expect(result.effect.rank).toBe(10);
    expect(result.enhancedEffect.rank).toBe(11);
    expect(result.enhancedEffect.effectId).toBe("damage-1");
    expect(result.expires).toBe("start-of-next-turn");
    expect(result.session.participants["hero-1"].extraEffort).toEqual({
      usedTurnKey: "round-1:hero-1",
      pendingFatigue: 1,
    });
    expect(session).toEqual(beforeSession);
    expect(power).toEqual(beforePower);
  });

  it("rejects a permanent effect before consuming effort", () => {
    const permanentPower: Power = {
      ...power,
      effects: [{ ...power.effects[0], duration: "permanente" }],
    };
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortPower(session, { ...request, power: permanentPower }),
    ).toThrow("extra effort power cannot enhance permanent effects");
    expect(session).toEqual(before);
  });

  it("rejects an unknown effect before consuming effort", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortPower(session, { ...request, effectId: "missing" }),
    ).toThrow("power effect was not found");
    expect(session).toEqual(before);
  });

  it("rejects a second power benefit in the same turn", () => {
    const first = executeExtraEffortPower(sessionWithHero(), request);
    const before = structuredClone(first.session);

    expect(() => executeExtraEffortPower(first.session, request)).toThrow(
      "extra effort already used this turn",
    );
    expect(first.session).toEqual(before);
  });

  it("rejects a missing participant without mutating the session", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortPower(session, {
        ...request,
        participantId: "missing",
      }),
    ).toThrow("participant must exist");
    expect(session).toEqual(before);
  });
});
