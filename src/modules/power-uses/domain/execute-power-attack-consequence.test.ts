import { describe, expect, it, vi } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from "../../encounter-state";
import type { EncounterState } from "../../encounter-state";
import { applySessionEvent, createSessionState } from "../../session-state";
import type { AttackConsequence } from "../../combat-consequences";
import type { Effect, Power } from "../../powers";
import type { PowerAttackUseRequest } from "./execute-power-attack";
import {
  executePowerAttackWithConsequence,
  executePowerAttackWithConsequences,
  type PowerAttackWithConsequenceRequest,
  type PowerAttackWithConsequencesRequest,
} from "./execute-power-attack-consequence";

const effect: Effect = {
  id: "strike-1",
  name: "Golpe",
  baseCost: 1,
  description: "Um ataque explícito",
  category: "ataque",
  action: "padrao",
  range: "perto",
  duration: "instantaneo",
};

const power: Power = {
  id: "power-1",
  name: "Golpe do herói",
  effects: [effect],
  rank: 5,
  descriptors: [],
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

function createUseRequest(): PowerAttackUseRequest {
  return {
    power,
    actorId: "hero-1",
    targetId: "villain-1",
    rule: { effectId: "strike-1", actionType: "standard" },
    modifiers: [],
    targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
  };
}

function createPluralRequest(
  consequences: readonly AttackConsequence[],
): PowerAttackWithConsequencesRequest {
  return { use: createUseRequest(), consequences };
}

function createSingularRequest(
  consequence: AttackConsequence,
): PowerAttackWithConsequenceRequest {
  return { use: createUseRequest(), consequence };
}

describe("power attack consequences", () => {
  it("forwards session restrictions before applying consequences", () => {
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
    const request = createPluralRequest([{ kind: "damage", amount: 2 }]);
    request.use.rule = { ...request.use.rule, actionType: "move" };

    expect(() =>
      executePowerAttackWithConsequences(
        createStartedEncounter(),
        session,
        request,
        () => 15,
      ),
    ).toThrow("dazed participant cannot take move or full action");
  });

  it("applies ordered consequences after a hit with one roll and action", () => {
    const rollD20 = vi.fn(() => 15);
    const result = executePowerAttackWithConsequences(
      createStartedEncounter(),
      createSessionState(),
      createPluralRequest([
        { kind: "damage", amount: 2, source: "strike-1" },
        {
          kind: "condition",
          condition: {
            id: "condition-1",
            participantId: "villain-1",
            conditionId: "stunned",
            label: "Atordoado",
            components: ["action"],
          },
        },
      ]),
      rollD20,
    );

    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(
      result.use.execution.encounter.actionsByParticipant["hero-1"].standard,
    ).toBe(0);
    expect(result.application.events.map((event) => event.type)).toEqual([
      "record-damage",
      "apply-condition",
    ]);
    expect(result.application.state.participants["villain-1"].damage).toBe(2);
  });

  it("does not apply consequences after a miss", () => {
    const session = createSessionState();
    const result = executePowerAttackWithConsequences(
      createStartedEncounter(),
      session,
      createPluralRequest([
        { kind: "damage", amount: 2 },
        { kind: "fatigue", amount: 1 },
      ]),
      () => 10,
    );

    expect(result.use.execution.resolution.outcome).toBe("miss");
    expect(result.application).toMatchObject({
      state: session,
      events: [],
      changed: false,
    });
  });

  it("rejects an empty list before rolling", () => {
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executePowerAttackWithConsequences(
        createStartedEncounter(),
        createSessionState(),
        createPluralRequest([]),
        rollD20,
      ),
    ).toThrow("attack consequences must not be empty");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("does not expose a partial transition for an invalid later item", () => {
    const encounter = createStartedEncounter();
    const session = createSessionState();
    const beforeEncounter = structuredClone(encounter);
    const beforeSession = structuredClone(session);
    const rollD20 = vi.fn(() => 15);

    expect(() =>
      executePowerAttackWithConsequences(
        encounter,
        session,
        createPluralRequest([
          { kind: "damage", amount: 2 },
          { kind: "fatigue", amount: 0 },
        ]),
        rollD20,
      ),
    ).toThrow("consequence amount must be a positive integer");
    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(encounter).toEqual(beforeEncounter);
    expect(session).toEqual(beforeSession);
  });

  it("keeps the singular API result shape", () => {
    const result = executePowerAttackWithConsequence(
      createStartedEncounter(),
      createSessionState(),
      createSingularRequest({ kind: "damage", amount: 2 }),
      () => 15,
    );

    expect(result.consequence).toMatchObject({
      event: {
        type: "record-damage",
        participantId: "villain-1",
        amount: 2,
      },
      changed: true,
    });
  });

  it("keeps input session and requests immutable", () => {
    const encounter = createStartedEncounter();
    const session = createSessionState();
    const request = createPluralRequest([{ kind: "damage", amount: 2 }]);
    const beforeEncounter = structuredClone(encounter);
    const beforeSession = structuredClone(session);
    const beforeRequest = structuredClone(request);

    executePowerAttackWithConsequences(encounter, session, request, () => 15);

    expect(encounter).toEqual(beforeEncounter);
    expect(session).toEqual(beforeSession);
    expect(request).toEqual(beforeRequest);
  });
});
