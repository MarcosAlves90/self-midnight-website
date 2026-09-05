import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import type { Effect, Power } from "../../powers";
import {
  executePowerNullify,
  type PowerNullifyUseRequest,
} from "./execute-power-nullify";

const nullifyEffect: Effect = {
  id: "nulificar",
  name: "Nulificar",
  baseCost: 1,
  description: "Desliga efeitos de um descritor.",
  category: "controle",
  action: "padrao",
  range: "distancia",
  duration: "instantaneo",
};

const nullifyPower: Power = {
  id: "nullify-power-1",
  name: "Campo nulo",
  effects: [nullifyEffect],
  rank: 5,
  descriptors: ["energia"],
  modifiers: [],
};

function createStartedEncounter(): EncounterState {
  let state = createEncounterState("encounter-1");
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "hero-1", label: "Herói", initiative: 10 },
  }).state;
  state = applyEncounterEvent(state, {
    type: "add-participant",
    participant: { id: "villain-1", label: "Vilão", initiative: 5 },
  }).state;
  return applyEncounterEvent(state, { type: "start-encounter" }).state;
}

function request(
  targetEffect: PowerNullifyUseRequest["targetEffect"] = {
    effectId: "barreira-1",
    effectRank: 8,
    descriptors: ["energia"],
    innate: false,
    targetRole: "user",
    targetWill: 10,
  },
): PowerNullifyUseRequest {
  return {
    use: {
      power: nullifyPower,
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "nulificar", actionType: "standard" },
      modifiers: [{ label: "Ataque", value: 2 }],
      targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
    },
    targetEffect,
    counterModifiers: [],
    targetModifiers: [],
  };
}

describe("power nullify use", () => {
  it("returns miss without rolling the opposed check", () => {
    const roller = vi.fn(() => 1);

    const result = executePowerNullify(
      createStartedEncounter(),
      request(),
      roller,
    );

    expect(result.outcome).toBe("miss");
    expect(result.counter).toBeNull();
    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.attack.execution.action).toEqual({
      type: "spend-action",
      participantId: "hero-1",
      actionType: "standard",
    });
  });

  it("nullifies the user's effect when the opposed check wins", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      request(),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1),
    );

    expect(result.outcome).toBe("nullified");
    expect(result.targetResistance).toBe(10);
    expect(result.counter?.winner).toBe("first");
    expect(result.counter?.second.request.modifiers).toContainEqual({
      label: "Resistência do efeito",
      value: 10,
    });
  });

  it("uses the higher value between effect rank and Will for the user", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      request({
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "user",
        targetWill: 20,
      }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(1),
    );

    expect(result.targetResistance).toBe(20);
    expect(result.outcome).toBe("nullified");
  });

  it("uses only effect rank when the target is the subject", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      request({
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "subject",
      }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1),
    );

    expect(result.targetResistance).toBe(8);
    expect(result.outcome).toBe("nullified");
  });

  it("reports a failed opposed check without mutating the encounter", () => {
    const encounter = createStartedEncounter();
    const snapshot = structuredClone(encounter);

    const result = executePowerNullify(
      encounter,
      request(),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1)
        .mockReturnValueOnce(20),
    );

    expect(result.outcome).toBe("not-nullified");
    expect(result.counter?.winner).toBe("second");
    expect(encounter).toEqual(snapshot);
  });

  it.each([
    [
      "empty effect id",
      {
        effectId: "",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "subject",
      },
      "power nullify target effect id must not be empty",
    ],
    [
      "negative effect rank",
      {
        effectId: "barreira-1",
        effectRank: -1,
        descriptors: ["energia"],
        innate: false,
        targetRole: "subject",
      },
      "power nullify target effect rank must be a non-negative integer",
    ],
    [
      "user without Will",
      {
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["energia"],
        innate: false,
        targetRole: "user",
      },
      "power nullify user target Will must be finite",
    ],
  ] as const)("rejects %s before rolling", (_case, targetEffect, message) => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerNullify(
        createStartedEncounter(),
        request(targetEffect),
        roller,
      ),
    ).toThrow(message);
    expect(roller).not.toHaveBeenCalled();
  });

  it("allows a matching descriptor after normalizing case and accents", () => {
    const result = executePowerNullify(
      createStartedEncounter(),
      request({
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: [" ENERGÍA "],
        innate: false,
        targetRole: "user",
        targetWill: 10,
      }),
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(1),
    );

    expect(result.outcome).toBe("nullified");
  });

  it.each([
    [
      "an incompatible descriptor",
      request({
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: ["magia"],
        innate: false,
        targetRole: "user",
        targetWill: 10,
      }),
      "power nullify descriptors do not match target effect",
    ],
    [
      "a descriptorless target",
      request({
        effectId: "barreira-1",
        effectRank: 8,
        descriptors: [],
        innate: false,
        targetRole: "user",
        targetWill: 10,
      }),
      "power nullify descriptors do not match target effect",
    ],
  ] as const)("rejects %s before rolling", (_case, invalid, message) => {
    const encounter = createStartedEncounter();
    const snapshot = structuredClone(encounter);
    const roller = vi.fn(() => 15);

    expect(() => executePowerNullify(encounter, invalid, roller)).toThrow(
      message,
    );
    expect(roller).not.toHaveBeenCalled();
    expect(encounter).toEqual(snapshot);
  });

  it("rejects a descriptorless Nullify power before rolling", () => {
    const invalid = request();
    invalid.use.power = { ...nullifyPower, descriptors: [] };
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerNullify(createStartedEncounter(), invalid, roller),
    ).toThrow("power nullify descriptors do not match target effect");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects an innate target before rolling", () => {
    const roller = vi.fn(() => 15);

    expect(() =>
      executePowerNullify(
        createStartedEncounter(),
        request({
          effectId: "barreira-1",
          effectRank: 8,
          descriptors: ["energia"],
          innate: true,
          targetRole: "user",
          targetWill: 10,
        }),
        roller,
      ),
    ).toThrow("power nullify cannot target innate effect");
    expect(roller).not.toHaveBeenCalled();
  });

  it("requires the Nullify effect in the composed attack", () => {
    const invalid = request();
    invalid.use.rule = { effectId: "outro-efeito", actionType: "standard" };

    expect(() =>
      executePowerNullify(createStartedEncounter(), invalid, () => 15),
    ).toThrow("power nullify use must target the nulificar effect");
  });

  it.each([
    ["range", { range: "perto" }, "power nullify requires distance range"],
    [
      "action",
      { action: "movimento" },
      "power nullify requires standard action",
    ],
  ] as const)(
    "rejects a non-%s configured profile before rolling",
    (_field, option, message) => {
      const roller = vi.fn(() => 15);
      const invalid = request();
      invalid.use.power = {
        ...nullifyPower,
        effectOptions: { nulificar: option },
      };

      expect(() =>
        executePowerNullify(createStartedEncounter(), invalid, roller),
      ).toThrow(message);
      expect(roller).not.toHaveBeenCalled();
    },
  );
});
