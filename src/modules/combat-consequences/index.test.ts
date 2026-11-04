import { describe, expect, it } from "vitest";

import { resolveAttack, resolveSavingThrow } from "../combat-resolution";
import { applySessionEvent, createSessionState } from "../session-state";
import {
  applyAttackConsequence,
  applyAttackConsequences,
  applyAfflictionStage,
  applyDamageResistanceConsequences,
  applySavingThrowConsequence,
  applySavingThrowConsequences,
  executeMoribundFortitudeCheck,
  executeMoribundTreatment,
  executeTreatmentDiseasePoison,
  selectSavingThrowConsequences,
  type AttackConsequence,
  type SavingThrowConsequence,
  validateSavingThrowConsequenceRules,
} from ".";
import type {
  AfflictionStage,
  MoribundTreatmentRequest,
  TreatmentDiseasePoisonRequest,
} from ".";

describe("combat-consequences public API", () => {
  it("applies an explicit failed-save consequence through the module barrel", () => {
    const resolution = resolveSavingThrow(
      {
        attackerId: "villain-1",
        targetId: "hero-1",
        effectId: "stun-1",
        save: "fortitude",
        modifiers: [],
        difficulty: { label: "CD", value: 15, kind: "cd" },
      },
      () => 10,
    );
    const consequence: SavingThrowConsequence = {
      kind: "damage",
      amount: 2,
    };

    const result = applySavingThrowConsequence(
      createSessionState(),
      resolution,
      consequence,
    );

    expect(result.state.participants["hero-1"].damage).toBe(2);
    expect(result.changed).toBe(true);
  });

  it("exposes an explicit attack consequence through the module barrel", () => {
    const resolution = resolveAttack(
      {
        attackerId: "hero-1",
        targetId: "villain-1",
        effectId: "strike-1",
        modifiers: [],
        targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
      },
      () => 15,
    );
    const consequence: AttackConsequence = { kind: "damage", amount: 2 };

    const result = applyAttackConsequence(
      createSessionState(),
      resolution,
      consequence,
    );

    expect(result.state.participants["villain-1"].damage).toBe(2);
    expect(result.changed).toBe(true);
  });

  it("exposes multiple attack consequences through the module barrel", () => {
    const resolution = resolveAttack(
      {
        attackerId: "hero-1",
        targetId: "villain-1",
        effectId: "strike-1",
        modifiers: [],
        targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
      },
      () => 15,
    );

    const result = applyAttackConsequences(
      createSessionState(),
      resolution,
      [
        { kind: "damage", amount: 1 },
        { kind: "fatigue", amount: 1 },
      ],
    );

    expect(result.events).toHaveLength(2);
  });

  it("exposes affliction stage selection through the module barrel", () => {
    const resolution = resolveSavingThrow(
      {
        attackerId: "villain-1",
        targetId: "hero-1",
        effectId: "affliction-1",
        save: "fortitude",
        modifiers: [],
        difficulty: { label: "CD", value: 15, kind: "cd" },
      },
      () => 10,
    );
    const stages: readonly AfflictionStage[] = [
      {
        failureDegree: 1,
        condition: {
          id: "stage-1",
          participantId: "hero-1",
          conditionId: "impaired",
          label: "Impedido",
          components: ["action"],
        },
      },
      {
        failureDegree: 2,
        condition: {
          id: "stage-2",
          participantId: "hero-1",
          conditionId: "disabled",
          label: "Debilitado",
          components: ["action", "defense"],
        },
      },
    ];

    const result = applyAfflictionStage(
      createSessionState(),
      resolution,
      stages,
    );

    expect(result.stage?.failureDegree).toBe(2);
    expect(result.changed).toBe(true);
  });

  it("exposes damage resistance consequences through the module barrel", () => {
    const resolution = resolveSavingThrow(
      {
        attackerId: "hero-1",
        targetId: "villain-1",
        effectId: "dano",
        save: "resistencia",
        modifiers: [],
        difficulty: { label: "CD", value: 15, kind: "cd" },
      },
      () => 14,
    );

    const result = applyDamageResistanceConsequences(
      createSessionState(),
      resolution,
      "hero-1",
    );

    expect(result.degree).toBe(1);
    expect(result.changed).toBe(true);
  });

  it("exposes the Moribundo Fortitude check through the module barrel", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "moribund-1",
        participantId: "hero-1",
        conditionId: "moribundo",
        label: "Moribundo",
        components: ["condition"],
      },
    }).state;

    const result = executeMoribundFortitudeCheck(
      session,
      { participantId: "hero-1", modifiers: [] },
      () => 15,
    );

    expect(result.status).toBe("continues");
  });

  it("exposes Moribundo Treatment through the module barrel", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "moribund-1",
        participantId: "hero-2",
        conditionId: "moribundo",
        label: "Moribundo",
        components: ["condition"],
      },
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "actor-condition-1",
        participantId: "hero-1",
        conditionId: "alerta",
        label: "Alerta",
        components: ["condition"],
      },
    }).state;

    const request: MoribundTreatmentRequest = {
      actorId: "hero-1",
      targetId: "hero-2",
      skills: [
        {
          id: "TRATAMENTO",
          name: "Tratamento",
          attribute: "INT",
          value: 4,
          onlyTrained: true,
        },
      ],
      attributes: [
        {
          id: "INT",
          name: "Intelecto",
          abbreviation: "INT",
          color: "blue",
          value: 3,
          type: "attribute",
        },
      ],
    };

    const result = executeMoribundTreatment(session, request, () => 15);

    expect(result.status).toBe("stabilized");
  });

  it("exposes disease and poison Treatment through the module barrel", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "actor-condition-1",
        participantId: "hero-1",
        conditionId: "alerta",
        label: "Alerta",
        components: ["condition"],
      },
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "target-condition-1",
        participantId: "hero-2",
        conditionId: "alerta",
        label: "Alerta",
        components: ["condition"],
      },
    }).state;

    const request: TreatmentDiseasePoisonRequest = {
      actorId: "hero-1",
      targetId: "hero-2",
      descriptors: ["doença"],
      skills: [
        {
          id: "TRATAMENTO",
          name: "Tratamento",
          attribute: "INT",
          value: 4,
          onlyTrained: true,
        },
      ],
      attributes: [
        {
          id: "INT",
          name: "Intelecto",
          abbreviation: "INT",
          color: "blue",
          value: 3,
          type: "attribute",
        },
      ],
      difficulty: { label: "CD", value: 15, kind: "cd" },
    };

    const result = executeTreatmentDiseasePoison(session, request, () => 15);

    expect(result.bonus).toBe(2);
  });

  it("exposes multiple saving throw consequences through the module barrel", () => {
    const resolution = resolveSavingThrow(
      {
        attackerId: "villain-1",
        targetId: "hero-1",
        effectId: "stun-1",
        save: "fortitude",
        modifiers: [],
        difficulty: { label: "CD", value: 15, kind: "cd" },
      },
      () => 10,
    );

    const result = applySavingThrowConsequences(
      createSessionState(),
      resolution,
      [
        { kind: "damage", amount: 1 },
        { kind: "fatigue", amount: 1 },
      ],
    );

    expect(result.events).toHaveLength(2);
  });

  it("exposes consequence table selection through the module barrel", () => {
    const resolution = resolveSavingThrow(
      {
        attackerId: "villain-1",
        targetId: "hero-1",
        effectId: "affliction-1",
        save: "fortitude",
        modifiers: [],
        difficulty: { label: "CD", value: 15, kind: "cd" },
      },
      () => 10,
    );

    const result = selectSavingThrowConsequences(resolution, [
      { failureDegree: 1, consequences: [{ kind: "damage", amount: 1 }] },
    ]);

    expect(result.rule?.failureDegree).toBe(1);
    expect(() =>
      validateSavingThrowConsequenceRules([
        { failureDegree: 1, consequences: [{ kind: "damage", amount: 1 }] },
      ]),
    ).not.toThrow();
  });
});
