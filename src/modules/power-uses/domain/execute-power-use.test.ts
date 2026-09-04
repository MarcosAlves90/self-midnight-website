import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import type { Power } from "../../powers";
import { applySessionEvent, createSessionState } from "../../session-state";
import { executePowerUse, type PowerUseRequest } from "./execute-power-use";

const power: Power = {
  id: "power-1",
  name: "Poder de teste",
  effects: [
    {
      id: "strike-1",
      name: "Golpe",
      baseCost: 1,
      description: "Ataque",
      category: "ataque",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
    {
      id: "stun-1",
      name: "Atordoar",
      baseCost: 1,
      description: "Salvamento",
      category: "controle",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
    },
  ],
  rank: 5,
  descriptors: [],
  modifiers: [],
};

function startedEncounter(): EncounterState {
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

const attackRequest: PowerUseRequest = {
  kind: "attack",
  power,
  actorId: "hero-1",
  targetId: "villain-1",
  rule: { effectId: "strike-1", actionType: "standard" },
  modifiers: [],
  targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
};

const savingThrowRequest: PowerUseRequest = {
  kind: "saving-throw",
  power,
  actorId: "hero-1",
  targetId: "villain-1",
  rule: { effectId: "stun-1", actionType: "standard", save: "fortitude" },
  modifiers: [],
  difficulty: { label: "CD", value: 15, kind: "cd" },
};

describe("power use dispatcher", () => {
  it("forwards session restrictions to the selected power executor", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "apply-condition",
      condition: {
        id: "dazed-1",
        participantId: "hero-1",
        conditionId: "tonto",
        label: "Tonto",
        components: ["action"],
      },
    }).state;

    expect(() =>
      executePowerUse(
        startedEncounter(),
        {
          ...attackRequest,
          rule: { ...attackRequest.rule, actionType: "move" },
        },
        () => 15,
        session,
      ),
    ).toThrow("dazed participant cannot take move or full action");
  });

  it("dispatches an attack without adding another resolution", () => {
    const rollD20 = vi.fn(() => 15);
    const result = executePowerUse(startedEncounter(), attackRequest, rollD20);

    expect(result).toMatchObject({
      kind: "attack",
      effectId: "strike-1",
      execution: { resolution: { outcome: "hit" } },
    });
    expect(rollD20).toHaveBeenCalledTimes(1);
  });

  it("dispatches a saving throw with its specialized result", () => {
    const result = executePowerUse(
      startedEncounter(),
      savingThrowRequest,
      () => 10,
    );

    expect(result).toMatchObject({
      kind: "saving-throw",
      effectId: "stun-1",
      execution: { resolution: { outcome: "failed" } },
    });
  });

  it("rejects an unknown kind before rolling", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executePowerUse(
        startedEncounter(),
        { ...attackRequest, kind: "unknown" } as never,
        rollD20,
      ),
    ).toThrow("power use kind is invalid");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("keeps the discriminated request immutable", () => {
    const before = structuredClone(attackRequest);

    executePowerUse(startedEncounter(), attackRequest, () => 15);

    expect(attackRequest).toEqual(before);
  });
});
