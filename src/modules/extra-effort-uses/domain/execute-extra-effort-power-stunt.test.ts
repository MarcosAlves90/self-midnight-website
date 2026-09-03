import { describe, expect, it } from "vitest";

import { applySessionEvent, createSessionState } from "../../session-state";
import { executeExtraEffortPowerStunt } from "./execute-extra-effort-power-stunt";
import type { SessionState } from "../../session-state";
import type { Power } from "../../powers";
import type { ExtraEffortPowerStuntRequest } from "./types";

const alternative: Power = {
  id: "power-1-alt",
  name: "Prisão de Energia",
  effects: [
    {
      id: "affliction-1",
      name: "Aflição",
      baseCost: 2,
      description: "Contém o alvo.",
      category: "controle",
      action: "padrao",
      range: "perto",
      duration: "sustentado",
    },
  ],
  rank: 10,
  descriptors: ["energia"],
  modifiers: [],
};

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
  alternatives: [alternative],
};

function sessionWithHero(): SessionState {
  return applySessionEvent(createSessionState(), {
    type: "record-damage",
    participantId: "hero-1",
    amount: 1,
  }).state;
}

const request: ExtraEffortPowerStuntRequest = {
  participantId: "hero-1",
  turnKey: "round-1:hero-1",
  power,
  alternativePowerId: "power-1-alt",
  alternativeEffectId: "affliction-1",
};

describe("executeExtraEffortPowerStunt", () => {
  it("makes a declared non-permanent alternative available until the scene ends", () => {
    const session = sessionWithHero();
    const beforeSession = structuredClone(session);
    const beforePower = structuredClone(power);

    const result = executeExtraEffortPowerStunt(session, request);

    expect(result.request).toBe(request);
    expect(result.powerId).toBe("power-1");
    expect(result.alternativePowerId).toBe("power-1-alt");
    expect(result.effect.effectId).toBe("affliction-1");
    expect(result.effect.duration).toBe("sustentado");
    expect(result.expires).toBe("end-of-scene-or-effect-duration");
    expect(result.session.participants["hero-1"].extraEffort).toEqual({
      usedTurnKey: "round-1:hero-1",
      pendingFatigue: 1,
    });
    expect(session).toEqual(beforeSession);
    expect(power).toEqual(beforePower);
  });

  it("rejects a permanent alternative effect before consuming effort", () => {
    const permanentPower: Power = {
      ...power,
      alternatives: [
        {
          ...alternative,
          effects: [{ ...alternative.effects[0], duration: "permanente" }],
        },
      ],
    };
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortPowerStunt(session, {
        ...request,
        power: permanentPower,
      }),
    ).toThrow("extra-effort power stunt cannot use permanent effects");
    expect(session).toEqual(before);
  });

  it("rejects an undeclared alternative before consuming effort", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortPowerStunt(session, {
        ...request,
        alternativePowerId: "missing",
      }),
    ).toThrow("power alternative was not found");
    expect(session).toEqual(before);
  });

  it("rejects an unknown alternative effect before consuming effort", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortPowerStunt(session, {
        ...request,
        alternativeEffectId: "missing",
      }),
    ).toThrow("power effect was not found");
    expect(session).toEqual(before);
  });

  it("rejects a second power stunt in the same turn", () => {
    const first = executeExtraEffortPowerStunt(sessionWithHero(), request);
    const before = structuredClone(first.session);

    expect(() => executeExtraEffortPowerStunt(first.session, request)).toThrow(
      "extra effort already used this turn",
    );
    expect(first.session).toEqual(before);
  });

  it("rejects a missing participant without mutating the session", () => {
    const session = sessionWithHero();
    const before = structuredClone(session);

    expect(() =>
      executeExtraEffortPowerStunt(session, {
        ...request,
        participantId: "missing",
      }),
    ).toThrow("participant must exist");
    expect(session).toEqual(before);
  });
});
