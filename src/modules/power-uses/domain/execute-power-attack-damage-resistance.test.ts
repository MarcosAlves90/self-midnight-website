import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import { createSessionState } from "../../session-state";
import type { Effect, Power } from "../../powers";
import {
  executePowerAttackWithDamageResistance,
  type PowerAttackWithDamageResistanceRequest,
} from "./execute-power-attack-damage-resistance";

const effect: Effect = {
  id: "dano",
  name: "Dano",
  baseCost: 1,
  description: "Dano físico",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const power: Power = {
  id: "power-1",
  name: "Rajada",
  effects: [effect],
  rank: 5,
  descriptors: [],
  modifiers: [],
};

function createStartedEncounter() {
  let encounter = createEncounterState("encounter-1");
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant",
    participant: { id: "villain-1", label: "Vilão", initiative: 5 },
  }).state;
  return applyEncounterEvent(encounter, { type: "start-encounter" }).state;
}

function request(): PowerAttackWithDamageResistanceRequest {
  return {
    use: {
      power,
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "dano", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
    },
    resistanceModifiers: [{ label: "Resistência", value: 5 }],
  };
}

describe("executePowerAttackWithDamageResistance", () => {
  it("derives the damage resistance save after a hit", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9);

    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request(),
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(2);
    expect(result.attack.execution.resolution.outcome).toBe("hit");
    expect(result.resistance?.request.save).toBe("resistencia");
    expect(result.resistance?.request.difficulty).toEqual({
      label: "CD de Resistência",
      value: 20,
      kind: "cd",
    });
    expect(result.resistance?.outcome).toBe("failed");
    expect(result.consequence?.degree).toBe(2);
    expect(result.session.participants["villain-1"].conditions).toMatchObject([
      { conditionId: "tonto", duration: { kind: "turns", remaining: 1 } },
    ]);
    expect(
      result.attack.execution.encounter.actionsByParticipant["hero-1"].standard,
    ).toBe(0);
  });

  it("does not roll resistance after a miss", () => {
    const rollD20 = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(1);

    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request(),
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(result.attack.execution.resolution.outcome).toBe("miss");
    expect(result.resistance).toBeNull();
  });

  it("returns a resisted result without consuming another action", () => {
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(15),
    );

    expect(result.resistance?.outcome).toBe("resisted");
    expect(
      result.attack.execution.encounter.actionsByParticipant["hero-1"],
    ).toEqual({
      standard: 0,
      move: 1,
      free: 1,
    });
  });

  it("automatically includes prior damage penalties in the next resistance", () => {
    const first = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      request(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9),
    );

    const second = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      first.session,
      request(),
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(15),
    );

    expect(second.resistance?.request.modifiers).toEqual([
      { label: "Resistência", value: 5 },
      { label: "Dano: penalidade de Resistência", value: -1 },
    ]);
    expect(second.resistance?.outcome).toBe("failed");
  });

  it("uses an effective rank override and rejects non-damage effects", () => {
    const overriddenPower = {
      ...power,
      effectOptions: { dano: { rank: 8 } },
    };
    const overriddenRequest = {
      ...request(),
      use: { ...request().use, power: overriddenPower },
    };
    const result = executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      createSessionState(),
      overriddenRequest,
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(15),
    );
    expect(result.resistance?.request.difficulty.value).toBe(23);

    const roller = vi.fn(() => 15);
    expect(() =>
      executePowerAttackWithDamageResistance(
        createStartedEncounter(),
        createSessionState(),
        {
          ...request(),
          use: {
            ...request().use,
            power: { ...power, effects: [{ ...effect, id: "controle" }] },
            rule: { effectId: "controle", actionType: "standard" },
          },
        },
        roller,
      ),
    ).toThrow("power effect is not damage");
    expect(roller).not.toHaveBeenCalled();
  });

  it("does not mutate the request or session", () => {
    const currentRequest = request();
    const session = createSessionState();
    const beforeRequest = structuredClone(currentRequest);
    const beforeSession = structuredClone(session);

    executePowerAttackWithDamageResistance(
      createStartedEncounter(),
      session,
      currentRequest,
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(15),
    );

    expect(currentRequest).toEqual(beforeRequest);
    expect(session).toEqual(beforeSession);
  });
});
