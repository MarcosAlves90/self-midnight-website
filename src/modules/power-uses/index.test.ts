import { describe, expect, it } from "vitest";

import * as powerUsesPublicApi from ".";

import { applyEncounterEvent, createEncounterState } from "../encounter-state";
import type { EncounterState } from "../encounter-state";
import {
  applySessionEvent,
  createSessionState,
  type SessionState,
} from "../session-state";
import {
  executePowerAttack,
  getPowerSavingThrowDifficulty,
  type PowerAttackUseRequest,
  executePowerAttackWithConsequences,
  type PowerAttackWithConsequencesRequest,
  executePowerAttackWithDamageResistance,
  executePowerAttackWithAffliction,
  executePowerAttackWithAfflictionOutcome,
  executeHomingPowerAttackWithAffliction,
  type PowerAttackWithDamageResistanceRequest,
  executeSecondaryPowerAttackWithDamageResistance,
  executePowerSavingThrow,
  executePowerSavingThrowWithSessionOutcome,
  type PowerSavingThrowUseRequest,
  executePowerSavingThrowWithConsequence,
  executePowerSavingThrowWithConsequences,
  executePowerCure,
  executePowerCureArea,
  executePowerCureAreaUse,
  executePowerCureAtDistance,
  executePowerCureAtPerception,
  executePowerCureDiseasePoisonArea,
  executePowerCureRetry,
  executePowerCureRestorative,
  executePowerCureStabilize,
  executePowerCureStabilizeArea,
  executePowerCureUse,
  type PowerCureUseRequest,
  type PowerCureDiseasePoisonAreaUseRequest,
  type PowerCureStabilizeUseRequest,
  type PowerSavingThrowWithConsequenceRequest,
  type PowerSavingThrowWithConsequencesRequest,
  executePowerSavingThrowWithConsequenceTable,
  type PowerSavingThrowWithConsequenceTableRequest,
  executePowerSavingThrowWithAffliction,
  executePowerSavingThrowWithAfflictionOutcome,
  type PowerSavingThrowWithAfflictionRequest,
  getMultiattackResistanceBonus,
  createPowerHomingMultiTargetAttackRequest,
  executeHomingMultiTargetPowerAttack,
  executePowerMultiattack,
  executePowerSplitAttack,
  executePowerSplitWithDamageResistance,
  executePowerSplitWithAffliction,
  executePowerSplitWithAfflictionOutcome,
  createPowerHomingSplitAfflictionRequest,
  executeHomingSplitAffliction,
  executePowerSplitWithWeaken,
  executePowerSplitWithWeakenOutcome,
  executePowerMultiattackWithDamageResistance,
  createPowerHomingMultiTargetDamageResistanceRequest,
  executeHomingMultiTargetPowerAttackWithDamageResistance,
  executePowerMultiattackWithWeaken,
  executePowerMultiattackWithWeakenOutcome,
  executePowerAttackWithWeakenOutcome,
  createPowerHomingMultiTargetWeakenRequest,
  executeHomingMultiTargetPowerAttackWithWeaken,
  executeHomingMultiTargetPowerAttackWithWeakenOutcome,
  executePowerMultiattackWithAffliction,
  executePowerMultiattackWithAfflictionOutcome,
  createPowerHomingMultiTargetAfflictionRequest,
  executeHomingMultiTargetPowerAttackWithAffliction,
  executeHomingMultiTargetPowerAttackWithAfflictionOutcome,
  executePowerNullify,
  executePowerNullifyArea,
  executePowerNullifyConcentrationMaintenance,
  executePowerNullifyConcentrationReactivation,
  executePowerNullifyRetry,
  executePowerNullifySimultaneous,
  PRECISE_NULLIFY_MODIFIER_ID,
  AREA_NULLIFY_MODIFIER_ID,
  SELECTIVE_NULLIFY_MODIFIER_ID,
  SUSTAINED_NULLIFY_MODIFIER_ID,
  RANDOMIZE_NULLIFY_MODIFIER_ID,
  executePowerUse,
  type PowerUseRequest,
  type PowerNullifyResistance,
  type PowerNullifyAreaDurationMode,
  type PowerNullifyTargetResistanceKind,
  type PowerNullifyUseRequest,
} from ".";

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

function sessionForEncounter(): SessionState {
  return {
    participants: {
      "hero-1": {
        conditions: [],
        damage: 0,
        fatigue: 0,
        heroPoints: 1,
        extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
        temporaryModifiers: [],
      },
      "villain-1": {
        conditions: [],
        damage: 0,
        fatigue: 0,
        heroPoints: 1,
        extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
        temporaryModifiers: [],
      },
    },
  };
}

describe("power-uses public API", () => {
  it("exposes the character saving throw outcome boundary", () => {
    expect(executePowerSavingThrowWithSessionOutcome).toBeTypeOf("function");
  });

  it("exposes the Affliction automatic-failure outcome boundary", () => {
    expect(executePowerSavingThrowWithAfflictionOutcome).toBeTypeOf("function");
  });

  it("exposes the attack Affliction automatic-failure outcome boundary", () => {
    expect(executePowerAttackWithAfflictionOutcome).toBeTypeOf("function");
  });

  it("exposes the Nullify Area modifier id and execution", () => {
    expect(AREA_NULLIFY_MODIFIER_ID).toBe("area");
    expect(SELECTIVE_NULLIFY_MODIFIER_ID).toBe("seletivo");
    expect(executePowerNullifyArea).toBeTypeOf("function");
  });

  it("exposes the Area Nullify duration mode contract", () => {
    const mode: PowerNullifyAreaDurationMode = "chosen-area";

    expect(mode).toBe("chosen-area");
  });

  it("exposes the Nullify Side Effect modifier id", () => {
    expect(powerUsesPublicApi).toHaveProperty(
      "SIDE_EFFECT_NULLIFY_MODIFIER_ID",
      "efeito-colateral",
    );
  });

  it("exposes the Nullify Precise modifier id", () => {
    expect(PRECISE_NULLIFY_MODIFIER_ID).toBe("preciso-nulificar");
  });

  it("exposes Split attack execution", () => {
    expect(executePowerSplitAttack).toBeTypeOf("function");
  });

  it("exposes Split Damage execution", () => {
    expect(executePowerSplitWithDamageResistance).toBeTypeOf("function");
  });

  it("exposes Split Affliction execution", () => {
    expect(executePowerSplitWithAffliction).toBeTypeOf("function");
  });

  it("exposes Split Affliction automatic-failure outcomes", () => {
    expect(executePowerSplitWithAfflictionOutcome).toBeTypeOf("function");
  });

  it("exposes Split Homing Affliction composition", () => {
    expect(createPowerHomingSplitAfflictionRequest).toBeTypeOf("function");
    expect(executeHomingSplitAffliction).toBeTypeOf("function");
  });

  it("exposes Split Weaken execution", () => {
    expect(executePowerSplitWithWeaken).toBeTypeOf("function");
  });

  it("exposes Split Weaken automatic-failure outcomes", () => {
    expect(executePowerSplitWithWeakenOutcome).toBeTypeOf("function");
  });

  it("exposes multi-target Weaken automatic-failure outcomes", () => {
    expect(executePowerMultiattackWithWeakenOutcome).toBeTypeOf("function");
  });

  it("exposes Homing Affliction composition", () => {
    expect(executeHomingPowerAttackWithAffliction).toBeTypeOf("function");
  });

  it("exposes multi-target Affliction composition", () => {
    expect(executePowerMultiattackWithAffliction).toBeTypeOf("function");
  });

  it("exposes multi-target Affliction automatic-failure outcomes", () => {
    expect(executePowerMultiattackWithAfflictionOutcome).toBeTypeOf("function");
  });

  it("exposes multi-target Homing Weaken composition", () => {
    expect(createPowerHomingMultiTargetWeakenRequest).toBeTypeOf("function");
    expect(executeHomingMultiTargetPowerAttackWithWeaken).toBeTypeOf(
      "function",
    );
  });

  it("exposes multi-target Homing Weaken automatic-failure outcomes", () => {
    expect(executeHomingMultiTargetPowerAttackWithWeakenOutcome).toBeTypeOf(
      "function",
    );
  });

  it("exposes the initial Affliction attack composition", () => {
    expect(executePowerAttackWithAffliction).toBeTypeOf("function");
  });

  it("exposes secondary Damage resistance through the public API", () => {
    expect(executeSecondaryPowerAttackWithDamageResistance).toBeTypeOf(
      "function",
    );
  });

  it("exposes the power saving difficulty derivation", () => {
    expect(getPowerSavingThrowDifficulty(5)).toEqual({
      label: "CD",
      value: 15,
      kind: "cd",
    });
  });

  it("exposes a power attack execution without internal imports", () => {
    const request: PowerAttackUseRequest = {
      power: {
        id: "power-1",
        name: "Golpe",
        effects: [
          {
            id: "strike-1",
            name: "Dano",
            baseCost: 1,
            description: "Ataque",
            category: "ataque",
            action: "padrao",
            range: "perto",
            duration: "instantaneo",
          },
        ],
        rank: 5,
        descriptors: [],
        modifiers: [],
      },
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "strike-1", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
    };

    const result = executePowerAttack(startedEncounter(), request, () => 15);

    expect(result.powerId).toBe("power-1");
    expect(result.execution.resolution.outcome).toBe("hit");
  });

  it("exposes and dispatches Nullify execution through the public API", () => {
    expect(executePowerNullify).toBeTypeOf("function");

    const request: PowerNullifyUseRequest & { kind: "nullify" } = {
      kind: "nullify",
      use: {
        power: {
          id: "power-1",
          name: "Campo nulo",
          effects: [
            {
              id: "nulificar",
              name: "Nulificar",
              baseCost: 1,
              description: "Controle",
              category: "controle",
              action: "padrao",
              range: "distancia",
              duration: "instantaneo",
            },
          ],
          rank: 5,
          descriptors: ["energia"],
          modifiers: [],
        },
        actorId: "hero-1",
        targetId: "villain-1",
        rule: { effectId: "nulificar", actionType: "standard" },
        modifiers: [],
        targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
      },
      targetEffect: {
        effectId: "barreira-1",
        effectRank: 5,
        descriptors: ["energia"],
        innate: false,
        targetRole: "user",
        targetWill: 5,
      },
    };

    const result = executePowerUse(
      startedEncounter(),
      request satisfies PowerUseRequest,
      (() => {
        const rolls = [15, 20, 1];
        let index = 0;
        return () => rolls[index++];
      })(),
    );

    expect(result.kind).toBe("nullify");
    if (result.kind !== "nullify") throw new Error("expected Nullify result");
    expect(result.outcome).toBe("nullified");
  });

  it("exports Nullify resistance types through the public API", () => {
    const configured: PowerNullifyResistance = "fortitude";
    const effective: PowerNullifyTargetResistanceKind = "effect-rank";

    expect(configured).toBe("fortitude");
    expect(effective).toBe("effect-rank");
  });

  it("exposes Nullify retry execution through the public API", () => {
    expect(executePowerNullifyRetry).toBeTypeOf("function");
  });

  it("exposes Nullify Concentration maintenance and reactivation", () => {
    expect(executePowerNullifyConcentrationMaintenance).toBeTypeOf("function");
    expect(executePowerNullifyConcentrationReactivation).toBeTypeOf("function");
  });

  it("exposes the Nullify Sustained modifier id", () => {
    expect(SUSTAINED_NULLIFY_MODIFIER_ID).toBe("sustentado-nulificar");
  });

  it("exposes the Nullify Randomize modifier id", () => {
    expect(RANDOMIZE_NULLIFY_MODIFIER_ID).toBe("randomizar-nulificar");
  });

  it("exposes a power saving throw execution through the public API", () => {
    const request: PowerSavingThrowUseRequest = {
      power: {
        id: "power-1",
        name: "Rajada mental",
        effects: [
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
      },
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "stun-1", actionType: "standard", save: "fortitude" },
      modifiers: [],
      difficulty: { label: "CD", value: 15, kind: "cd" },
    };

    const result = executePowerSavingThrow(
      startedEncounter(),
      request,
      () => 10,
    );

    expect(result.effectId).toBe("stun-1");
    expect(result.execution.resolution.outcome).toBe("failed");
  });

  it("exposes the saving throw consequence composition", () => {
    const request: PowerSavingThrowWithConsequenceRequest = {
      use: {
        power: {
          id: "power-1",
          name: "Rajada mental",
          effects: [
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
        },
        actorId: "hero-1",
        targetId: "villain-1",
        rule: { effectId: "stun-1", actionType: "standard", save: "fortitude" },
        modifiers: [],
        difficulty: { label: "CD", value: 15, kind: "cd" },
      },
      consequence: { kind: "damage", amount: 2 },
    };

    const result = executePowerSavingThrowWithConsequence(
      startedEncounter(),
      { participants: {} },
      request,
      () => 10,
    );

    expect(result.consequence.state.participants["villain-1"].damage).toBe(2);
  });

  it("exposes attack consequence composition through the public API", () => {
    const request: PowerAttackWithConsequencesRequest = {
      use: {
        power: {
          id: "power-1",
          name: "Golpe",
          effects: [
            {
              id: "strike-1",
              name: "Dano",
              baseCost: 1,
              description: "Ataque",
              category: "ataque",
              action: "padrao",
              range: "perto",
              duration: "instantaneo",
            },
          ],
          rank: 5,
          descriptors: [],
          modifiers: [],
        },
        actorId: "hero-1",
        targetId: "villain-1",
        rule: { effectId: "strike-1", actionType: "standard" },
        modifiers: [],
        targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
      },
      consequences: [
        { kind: "damage", amount: 1 },
        { kind: "fatigue", amount: 1 },
      ],
    };

    const result = executePowerAttackWithConsequences(
      startedEncounter(),
      { participants: {} },
      request,
      () => 15,
    );

    expect(result.application.events).toHaveLength(2);
  });

  it("exposes multiple saving throw consequences through the public API", () => {
    const request: PowerSavingThrowWithConsequencesRequest = {
      use: {
        power: {
          id: "power-1",
          name: "Rajada mental",
          effects: [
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
        },
        actorId: "hero-1",
        targetId: "villain-1",
        rule: { effectId: "stun-1", actionType: "standard", save: "fortitude" },
        modifiers: [],
        difficulty: { label: "CD", value: 15, kind: "cd" },
      },
      consequences: [
        { kind: "damage", amount: 1 },
        { kind: "fatigue", amount: 1 },
      ],
    };

    const result = executePowerSavingThrowWithConsequences(
      startedEncounter(),
      { participants: {} },
      request,
      () => 10,
    );

    expect(result.consequences.events).toHaveLength(2);
  });

  it("exposes the discriminated power use dispatcher", () => {
    const request: PowerUseRequest = {
      kind: "attack",
      power: {
        id: "power-1",
        name: "Golpe",
        effects: [
          {
            id: "strike-1",
            name: "Dano",
            baseCost: 1,
            description: "Ataque",
            category: "ataque",
            action: "padrao",
            range: "perto",
            duration: "instantaneo",
          },
        ],
        rank: 5,
        descriptors: [],
        modifiers: [],
      },
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "strike-1", actionType: "standard" },
      modifiers: [],
      targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
    };

    const result = executePowerUse(startedEncounter(), request, () => 15);

    expect(result.kind).toBe("attack");
    if (result.kind !== "attack") throw new Error("expected attack result");
    expect(result.execution.resolution.outcome).toBe("hit");
  });

  it("exposes table-driven saving throw execution", () => {
    const request: PowerSavingThrowWithConsequenceTableRequest = {
      use: {
        power: {
          id: "power-1",
          name: "Rajada mental",
          effects: [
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
        },
        actorId: "hero-1",
        targetId: "villain-1",
        rule: { effectId: "stun-1", actionType: "standard", save: "fortitude" },
        modifiers: [],
        difficulty: { label: "CD", value: 15, kind: "cd" },
      },
      rules: [
        { failureDegree: 1, consequences: [{ kind: "damage", amount: 1 }] },
      ],
    };

    const result = executePowerSavingThrowWithConsequenceTable(
      startedEncounter(),
      { participants: {} },
      request,
      () => 10,
    );

    expect(result.application?.events).toHaveLength(1);
  });

  it("exposes option-driven affliction execution", () => {
    const request: PowerSavingThrowWithAfflictionRequest = {
      use: {
        power: {
          id: "power-1",
          name: "Laço mental",
          effects: [
            {
              id: "aflicao",
              name: "Aflição",
              baseCost: 1,
              description: "Condição",
              category: "ataque",
              action: "padrao",
              range: "perto",
              duration: "instantaneo",
            },
          ],
          rank: 5,
          descriptors: [],
          modifiers: [],
        },
        actorId: "hero-1",
        targetId: "villain-1",
        rule: { effectId: "aflicao", actionType: "standard" },
        modifiers: [],
      },
      conditionInstanceIdPrefix: "use-1",
    };

    const result = executePowerSavingThrowWithAffliction(
      startedEncounter(),
      { participants: {} },
      request,
      () => 15,
    );

    expect(result.stages).toHaveLength(3);
    expect(result.application.stage).toBeNull();
  });

  it("exposes damage resistance execution", () => {
    const request: PowerAttackWithDamageResistanceRequest = {
      use: {
        power: {
          id: "power-1",
          name: "Rajada",
          effects: [
            {
              id: "dano",
              name: "Dano",
              baseCost: 1,
              description: "Dano",
              category: "ataque",
              action: "padrao",
              range: "perto",
              duration: "instantaneo",
            },
          ],
          rank: 5,
          descriptors: [],
          modifiers: [
            {
              id: "modifier-1",
              modifierId: "modifier-1",
              modifier: {
                id: "modifier-1",
                name: "Extra",
                type: "extra",
                costPerRank: 1,
                description: "Extra",
              },
            },
          ],
        },
        actorId: "hero-1",
        targetId: "villain-1",
        rule: { effectId: "dano", actionType: "standard" },
        modifiers: [],
        targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
      },
      resistanceModifiers: [{ label: "Resistência", value: 5 }],
    };

    const result = executePowerAttackWithDamageResistance(
      startedEncounter(),
      { participants: {} },
      request,
      () => 15,
    );

    expect(result.resistance?.request.save).toBe("resistencia");
    expect(result.moribundFortitude).toBeNull();
  });

  it("exposes Cure execution through the public barrel", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "moribund-1",
        participantId: "villain-1",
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
    const request: PowerCureUseRequest = {
      power: {
        id: "power-cure-1",
        name: "Cura",
        effects: [
          {
            id: "cura",
            name: "Cura",
            baseCost: 2,
            description: "Cura",
            category: "geral",
            action: "padrao",
            range: "perto",
            duration: "instantaneo",
          },
        ],
        rank: 1,
        descriptors: [],
        modifiers: [],
      },
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "cura", actionType: "standard" },
      modifiers: [],
    };

    const result = executePowerCure(
      startedEncounter(),
      session,
      request,
      () => 9,
    );

    expect(result.healed).toBe(1);
  });

  it("exposes area disease and poison Cure through the public barrel", () => {
    const request: PowerCureDiseasePoisonAreaUseRequest = {
      power: {
        id: "power-cure-disease-area-1",
        name: "Cura em Área",
        effects: [
          {
            id: "cura",
            name: "Cura",
            baseCost: 2,
            description: "Proteção contra doença e veneno",
            category: "geral",
            action: "padrao",
            range: "perto",
            duration: "instantaneo",
          },
        ],
        rank: 3,
        descriptors: [],
        modifiers: [
          {
            id: "area-1",
            modifierId: "area",
            modifier: {
              id: "area",
              name: "Área",
              type: "extra",
              costPerRank: 1,
              description: "Vários alvos",
            },
          },
        ],
      },
      actorId: "hero-1",
      targetIds: ["hero-1", "villain-1"],
      rule: { effectId: "cura", actionType: "standard" },
    };

    const result = executePowerCureDiseasePoisonArea(
      startedEncounter(),
      sessionForEncounter(),
      request,
    );

    expect(result.bonusByTarget).toEqual({ "hero-1": 3, "villain-1": 3 });
  });

  it("exposes automatic Cure stabilization through the public barrel", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "moribund-1",
        participantId: "villain-1",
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

    const request: PowerCureStabilizeUseRequest = {
      power: {
        id: "power-cure-stabilize-1",
        name: "Cura Estabilizadora",
        effects: [
          {
            id: "cura",
            name: "Cura",
            baseCost: 2,
            description: "Cura",
            category: "geral",
            action: "padrao",
            range: "perto",
            duration: "instantaneo",
          },
        ],
        rank: 1,
        descriptors: [],
        modifiers: [
          {
            id: "estabilizar-1",
            modifierId: "estabilizar",
            modifier: {
              id: "estabilizar",
              name: "Estabilizar",
              type: "extra",
              costPerRank: 1,
              appliesTo: ["cura"],
              description: "Estabiliza Moribundo.",
            },
          },
        ],
      },
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "cura", actionType: "standard" },
    };

    const result = executePowerCureStabilize(
      startedEncounter(),
      session,
      request,
    );

    expect(result.status).toBe("stabilized");
    expect(result.automatic).toBe(true);
  });

  it("exposes Cure dispatch through the public barrel", () => {
    let session = createSessionState();
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "moribund-dispatch-1",
        participantId: "villain-1",
        conditionId: "moribundo",
        label: "Moribundo",
        components: ["condition"],
      },
    }).state;
    session = applySessionEvent(session, {
      type: "apply-condition",
      condition: {
        id: "actor-dispatch-1",
        participantId: "hero-1",
        conditionId: "alerta",
        label: "Alerta",
        components: ["condition"],
      },
    }).state;

    const request: PowerCureUseRequest = {
      power: {
        id: "power-cure-dispatch-1",
        name: "Cura Estabilizadora",
        effects: [
          {
            id: "cura",
            name: "Cura",
            baseCost: 2,
            description: "Cura",
            category: "geral",
            action: "padrao",
            range: "perto",
            duration: "instantaneo",
          },
        ],
        rank: 1,
        descriptors: [],
        modifiers: [
          {
            id: "estabilizar-dispatch-1",
            modifierId: "estabilizar",
            modifier: {
              id: "estabilizar",
              name: "Estabilizar",
              type: "extra",
              costPerRank: 1,
              appliesTo: ["cura"],
              description: "Estabiliza Moribundo.",
            },
          },
        ],
      },
      actorId: "hero-1",
      targetId: "villain-1",
      rule: { effectId: "cura", actionType: "standard" },
      modifiers: [],
    };

    const result = executePowerCureUse(
      startedEncounter(),
      session,
      request,
      () => {
        throw new Error("automatic stabilization must not roll");
      },
    );

    expect(result.kind).toBe("automatic-stabilization");
  });

  it("exposes Cure retry through the public barrel", () => {
    expect(executePowerCureRetry).toBeTypeOf("function");
  });

  it("exposes simultaneous Nullify through the public barrel", () => {
    expect(executePowerNullifySimultaneous).toBeTypeOf("function");
  });

  it("exposes area Cure through the public barrel", () => {
    expect(executePowerCureArea).toBeTypeOf("function");
  });

  it("exposes area Cure dispatch and stabilization through the public barrel", () => {
    expect(executePowerCureAreaUse).toBeTypeOf("function");
    expect(executePowerCureStabilizeArea).toBeTypeOf("function");
  });

  it("exposes Restorative Cure through the public barrel", () => {
    expect(executePowerCureRestorative).toBeTypeOf("function");
  });

  it("exposes ranged Cure touch through the public barrel", () => {
    expect(executePowerCureAtDistance).toBeTypeOf("function");
  });

  it("exposes perception-range Cure through the public barrel", () => {
    expect(executePowerCureAtPerception).toBeTypeOf("function");
  });

  it("exposes the Multiattack resistance bonus through the public barrel", () => {
    expect(getMultiattackResistanceBonus).toBeTypeOf("function");
  });

  it("exposes multiple-target Multiattack through the public barrel", () => {
    expect(executePowerMultiattack).toBeTypeOf("function");
  });

  it("exposes the bounded multi-target Homing contract", () => {
    expect(createPowerHomingMultiTargetAttackRequest).toBeTypeOf("function");
    expect(executeHomingMultiTargetPowerAttack).toBeTypeOf("function");
  });

  it("exposes multiple-target Multiattack Damage through the public barrel", () => {
    expect(executePowerMultiattackWithDamageResistance).toBeTypeOf("function");
  });

  it("exposes multiple-target Homing Damage through the public barrel", () => {
    expect(createPowerHomingMultiTargetDamageResistanceRequest).toBeTypeOf(
      "function",
    );
    expect(executeHomingMultiTargetPowerAttackWithDamageResistance).toBeTypeOf(
      "function",
    );
  });

  it("exposes multiple-target Homing Affliction through the public barrel", () => {
    expect(createPowerHomingMultiTargetAfflictionRequest).toBeTypeOf(
      "function",
    );
    expect(executeHomingMultiTargetPowerAttackWithAffliction).toBeTypeOf(
      "function",
    );
    expect(executeHomingMultiTargetPowerAttackWithAfflictionOutcome).toBeTypeOf(
      "function",
    );
  });

  it("exposes multiple-target Multiattack Weaken through the public barrel", () => {
    expect(executePowerMultiattackWithWeaken).toBeTypeOf("function");
  });

  it("exposes the single-target Weaken outcome through the public barrel", () => {
    expect(executePowerAttackWithWeakenOutcome).toBeTypeOf("function");
  });
});
