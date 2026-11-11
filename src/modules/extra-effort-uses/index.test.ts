import { describe, expect, it } from "vitest";

import { applyEncounterEvent, createEncounterState } from "../encounter-state";
import { applySessionEvent, createSessionState } from "../session-state";
import {
  executeExtraEffortAttack,
  executeExtraEffortAction,
  executeExtraEffortBonus,
  executeExtraEffortOpposedSkill,
  executeExtraEffortPowerSavingThrow,
  executeExtraEffortPowerStuntSavingThrow,
  executeExtraEffortPowerStuntAttack,
  executeExtraEffortPower,
  executeExtraEffortPowerStunt,
  executeExtraEffortReroll,
  executeExtraEffortSave,
  executeExtraEffortSavingThrow,
  executeExtraEffortSkill,
  executeExtraEffortSkillMastery,
  executeExtraEffortTeamwork,
  executeExtraEffortSpeed,
  executeExtraEffortStrength,
} from ".";
import type {
  ExtraEffortAttackRequest,
  ExtraEffortActionRequest,
  ExtraEffortBonusRequest,
  ExtraEffortOpposedSkillRequest,
  ExtraEffortPowerSavingThrowRequest,
  ExtraEffortPowerStuntSavingThrowRequest,
  ExtraEffortPowerStuntAttackRequest,
  ExtraEffortPowerRequest,
  ExtraEffortPowerStuntRequest,
  ExtraEffortRerollRequest,
  ExtraEffortSaveRequest,
  ExtraEffortSavingThrowRequest,
  ExtraEffortSkillRequest,
  ExtraEffortSkillMasteryRequest,
  ExtraEffortTeamworkRequest,
  ExtraEffortSpeedRequest,
  ExtraEffortStrengthRequest,
} from ".";
import { resolveCheck } from "../check-resolution";
import type { Power } from "../powers";

describe("extra-effort-uses public barrel", () => {
  it("exports the action benefit operation and request contract", () => {
    let encounter = createEncounterState("encounter-1");
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant: { id: "hero-1", label: "Herói", initiative: 10 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "start-encounter",
    }).state;
    const request: ExtraEffortActionRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      actionType: "move",
    };
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;

    const result = executeExtraEffortAction(encounter, session, request);

    expect(result.encounter.actionsByParticipant["hero-1"].move).toBe(2);
  });

  it("exports the attack composition and carries the bonus into resolution", () => {
    let encounter = createEncounterState("encounter-1");
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant: { id: "hero-1", label: "Herói", initiative: 10 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant: { id: "villain-1", label: "Vilão", initiative: 5 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "start-encounter",
    }).state;
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    const request: ExtraEffortAttackRequest = {
      extraEffort: {
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        checkKind: "ataque",
        mode: "circumstance",
      },
      attack: {
        actionType: "standard",
        attack: {
          attackerId: "hero-1",
          targetId: "villain-1",
          effectId: "strike-1",
          modifiers: [{ label: "Ataque", value: 2 }],
          targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
        },
      },
    };

    const result = executeExtraEffortAttack(
      encounter,
      session,
      request,
      () => 11,
    );

    expect(result.attack.resolution.check.modifierTotal).toBe(4);
    expect(
      result.attack.encounter.actionsByParticipant["hero-1"].standard,
    ).toBe(0);
  });

  it("exports the saving throw composition and carries the bonus into resolution", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    const request: ExtraEffortSavingThrowRequest = {
      extraEffort: {
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        checkKind: "salvamento",
        mode: "circumstance",
      },
      savingThrow: {
        attackerId: "villain-1",
        targetId: "hero-1",
        effectId: "stun-1",
        save: "fortitude",
        modifiers: [{ label: "Fortitude", value: 2 }],
        difficulty: { label: "CD", value: 15, kind: "cd" },
      },
    };

    const result = executeExtraEffortSavingThrow(session, request, () => 11);

    expect(result.resolution.check.modifierTotal).toBe(4);
    expect(result.resolution.outcome).toBe("resisted");
  });

  it("exports the skill composition and carries the bonus into resolution", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    const request: ExtraEffortSkillRequest = {
      extraEffort: {
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        checkKind: "pericia",
        mode: "circumstance",
      },
      participantId: "hero-1",
      skill: {
        skillId: "INVESTIGACAO",
        skills: [
          {
            id: "INVESTIGACAO",
            name: "Investigação",
            attribute: "INT",
            value: 4,
            others: 1,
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
        target: { label: "CD", value: 18, kind: "cd" },
      },
    };

    const result = executeExtraEffortSkill(session, request, () => 7);

    if (result.resolution.kind !== "resolved") {
      throw new Error("expected a resolved Skill check");
    }
    expect(result.resolution.result.skill.check.modifierTotal).toBe(10);
    expect(result.resolution.result.skill.check.total).toBe(17);
  });

  it("exports the skill mastery composition and carries the bonus into resolution", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    const request: ExtraEffortSkillMasteryRequest = {
      extraEffort: {
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        checkKind: "pericia",
        mode: "circumstance",
      },
      participantId: "hero-1",
      skill: {
        skill: {
          skillId: "INVESTIGACAO",
          skills: [
            {
              id: "INVESTIGACAO",
              name: "Investigação",
              attribute: "INT",
              value: 4,
              others: 1,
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
          target: { label: "CD", value: 20, kind: "cd" },
        },
        masteredSkillIds: ["INVESTIGACAO"],
      },
    };

    const result = executeExtraEffortSkillMastery(session, request);

    if (result.resolution.kind !== "resolved") {
      throw new Error("expected a resolved Skill Mastery check");
    }
    expect(result.resolution.result.skill.check.modifierTotal).toBe(10);
    expect(result.resolution.result.skill.check.total).toBe(20);
  });

  it("exports the opposed skill composition and affects only the selected side", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    const request: ExtraEffortOpposedSkillRequest = {
      extraEffort: {
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        checkKind: "pericia",
        mode: "circumstance",
      },
      participantId: "hero-1",
      side: "first",
      opposed: {
        first: {
          actorId: "hero-1",
          label: "Furtividade",
          skill: {
            id: "FURTIVIDADE",
            name: "Furtividade",
            attribute: "AGI",
            value: 4,
          },
          attributes: [
            {
              id: "AGI",
              name: "Agilidade",
              abbreviation: "AGI",
              color: "amber",
              value: 3,
              type: "attribute",
            },
          ],
        },
        second: {
          actorId: "villain-1",
          label: "Percepção",
          skill: {
            id: "PERCEPCAO",
            name: "Percepção",
            attribute: "PRO",
            value: 2,
          },
          attributes: [
            {
              id: "PRO",
              name: "Prontidão",
              abbreviation: "PRO",
              color: "indigo",
              value: 2,
              type: "attribute",
            },
          ],
        },
      },
    };

    const result = executeExtraEffortOpposedSkill(session, request, () => 10);

    if (result.resolution.kind !== "resolved") {
      throw new Error("expected a resolved opposed skill check");
    }
    expect(result.resolution.result.first.check.modifierTotal).toBe(9);
    expect(result.resolution.result.second.check.modifierTotal).toBe(4);
  });

  it("exports the teamwork composition and affects only the selected participant", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    const request: ExtraEffortTeamworkRequest = {
      extraEffort: {
        participantId: "hero-1",
        turnKey: "round-1:hero-1",
        checkKind: "pericia",
        mode: "circumstance",
      },
      participantId: "hero-1",
      participant: { role: "leader" },
      teamwork: {
        leader: {
          actorId: "hero-1",
          label: "Furtividade",
          skill: {
            id: "FURTIVIDADE",
            name: "Furtividade",
            attribute: "AGI",
            value: 4,
          },
          attributes: [
            {
              id: "AGI",
              name: "Agilidade",
              abbreviation: "AGI",
              color: "amber",
              value: 3,
              type: "attribute",
            },
          ],
        },
        helpers: [],
        target: { label: "CD", value: 20, kind: "cd" },
      },
    };

    const result = executeExtraEffortTeamwork(session, request, () => 10);

    expect(result.resolution.kind).toBe("resolved");
    if (result.resolution.kind !== "resolved") return;

    expect(result.resolution.result.leader.check.modifierTotal).toBe(9);
    expect(result.resolution.result.effectiveLeader.check.modifierTotal).toBe(
      9,
    );
  });

  it("exports the enhanced power saving throw composition", () => {
    let encounter = createEncounterState("encounter-1");
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant: { id: "hero-1", label: "Herói", initiative: 10 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant: { id: "villain-1", label: "Vilão", initiative: 5 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "start-encounter",
    }).state;
    const session = {
      participants: {
        "hero-1": {
          conditions: [],
          damage: 1,
          fatigue: 0,
          heroPoints: 0,
          extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
          temporaryModifiers: [],
        },
      },
    };
    const request: ExtraEffortPowerSavingThrowRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      use: {
        power: {
          id: "power-1",
          name: "Rajada",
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
        rule: {
          effectId: "stun-1",
          actionType: "standard",
          save: "fortitude",
        },
        modifiers: [],
      },
    };

    const result = executeExtraEffortPowerSavingThrow(
      encounter,
      session,
      request,
      () => 10,
    );

    expect(result.power.enhancedEffect.rank).toBe(6);
    expect(result.use.execution.request.savingThrow.difficulty.value).toBe(16);
  });

  it("exports the power stunt saving throw composition", () => {
    const session = {
      participants: {
        "hero-1": {
          conditions: [],
          damage: 1,
          fatigue: 0,
          heroPoints: 0,
          extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
          temporaryModifiers: [],
        },
      },
    };
    const request: ExtraEffortPowerStuntSavingThrowRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      alternativePowerId: "power-1-alt",
      alternativeEffectId: "stun-1",
      use: {
        power: {
          id: "power-1",
          name: "Rajada",
          effects: [
            {
              id: "damage-1",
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
          alternatives: [
            {
              id: "power-1-alt",
              name: "Atordoar",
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
          ],
        },
        actorId: "hero-1",
        targetId: "villain-1",
        rule: {
          effectId: "stun-1",
          actionType: "standard",
          save: "fortitude",
        },
        modifiers: [],
      },
    };

    const result = executeExtraEffortPowerStuntSavingThrow(
      {
        id: "encounter-1",
        started: true,
        round: 1,
        participants: {
          "hero-1": { id: "hero-1", label: "Herói", initiative: 10 },
          "villain-1": { id: "villain-1", label: "Vilão", initiative: 5 },
        },
        initiativeOrder: ["hero-1", "villain-1"],
        activeParticipantId: "hero-1",
        actionsByParticipant: {
          "hero-1": { standard: 1, move: 1, free: 1 },
          "villain-1": { standard: 1, move: 1, free: 1 },
        },
      },
      session,
      request,
      () => 10,
    );

    expect(result.use.powerId).toBe("power-1-alt");
    expect(result.use.execution.request.savingThrow.difficulty.value).toBe(15);
  });

  it("exports the power stunt attack composition", () => {
    const session = {
      participants: {
        "hero-1": {
          conditions: [],
          damage: 1,
          fatigue: 0,
          heroPoints: 0,
          extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
          temporaryModifiers: [],
        },
      },
    };
    const request: ExtraEffortPowerStuntAttackRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      alternativePowerId: "power-1-alt",
      alternativeEffectId: "strike-1",
      use: {
        power: {
          id: "power-1",
          name: "Rajada",
          effects: [
            {
              id: "base-1",
              name: "Base",
              baseCost: 1,
              description: "Base",
              category: "ataque",
              action: "padrao",
              range: "perto",
              duration: "instantaneo",
            },
          ],
          rank: 5,
          descriptors: [],
          modifiers: [],
          alternatives: [
            {
              id: "power-1-alt",
              name: "Rajada alternativa",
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
              ],
              rank: 5,
              descriptors: [],
              modifiers: [],
            },
          ],
        },
        actorId: "hero-1",
        targetId: "villain-1",
        rule: { effectId: "strike-1", actionType: "standard" },
        modifiers: [],
        targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
      },
    };

    const result = executeExtraEffortPowerStuntAttack(
      {
        id: "encounter-1",
        started: true,
        round: 1,
        participants: {
          "hero-1": { id: "hero-1", label: "Herói", initiative: 10 },
          "villain-1": { id: "villain-1", label: "Vilão", initiative: 5 },
        },
        initiativeOrder: ["hero-1", "villain-1"],
        activeParticipantId: "hero-1",
        actionsByParticipant: {
          "hero-1": { standard: 1, move: 1, free: 1 },
          "villain-1": { standard: 1, move: 1, free: 1 },
        },
      },
      session,
      request,
      () => 15,
    );

    expect(result.attack.powerId).toBe("power-1-alt");
    expect(result.attack.execution.resolution.outcome).toBe("hit");
  });

  it("exports the reroll benefit operation and request contract", () => {
    const session = {
      participants: {
        "hero-1": {
          conditions: [],
          damage: 0,
          fatigue: 0,
          heroPoints: 1,
          extraEffort: { usedTurnKey: null, pendingFatigue: 0 },
          temporaryModifiers: [],
        },
      },
    };
    const request: ExtraEffortRerollRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      previous: resolveCheck({
        kind: "pericia",
        d20: 4,
        modifiers: [],
        target: { label: "CD", value: 10, kind: "cd" },
      }),
    };

    const result = executeExtraEffortReroll(session, request, () => 12);

    expect(result.rerolledD20).toBe(12);
    expect(
      result.session.participants["hero-1"].extraEffort.pendingFatigue,
    ).toBe(1);
  });

  it("exports the bonus benefit operation and returns a check modifier", () => {
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;
    const request: ExtraEffortBonusRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      checkKind: "ataque",
      mode: "increase-bonus",
      currentValue: 2,
    };

    const result = executeExtraEffortBonus(session, request);

    expect(result.checkKind).toBe("ataque");
    expect(result.modifier).toEqual({
      label: "Esforço extra",
      value: 3,
    });
  });

  it("exports the power benefit operation and returns the enhanced profile", () => {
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
    const request: ExtraEffortPowerRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      power,
      effectId: "damage-1",
    };
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;

    const result = executeExtraEffortPower(session, request);

    expect(result.enhancedEffect.rank).toBe(11);
    expect(result.expires).toBe("start-of-next-turn");
  });

  it("exports the power-stunt operation and resolves a declared alternative", () => {
    const alternative: Power = {
      id: "power-1-alt",
      name: "Prisão",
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
      descriptors: [],
      modifiers: [],
    };
    const power: Power = {
      id: "power-1",
      name: "Rajada",
      effects: [],
      rank: 10,
      descriptors: [],
      modifiers: [],
      alternatives: [alternative],
    };
    const request: ExtraEffortPowerStuntRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      power,
      alternativePowerId: "power-1-alt",
      alternativeEffectId: "affliction-1",
    };
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;

    const result = executeExtraEffortPowerStunt(session, request);

    expect(result.effect.effectId).toBe("affliction-1");
    expect(result.alternativePowerId).toBe("power-1-alt");
  });

  it("exports the save benefit without consuming an encounter action", () => {
    const request: ExtraEffortSaveRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      savingThrow: {
        attackerId: "villain-1",
        targetId: "hero-1",
        effectId: "stun-1",
        save: "fortitude",
        modifiers: [],
        difficulty: { label: "CD", value: 15, kind: "cd" },
      },
    };
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;

    const result = executeExtraEffortSave(session, request, () => 20);

    expect(result.resolution.outcome).toBe("resisted");
    expect(result.event.benefit).toBe("save");
  });

  it("exports the speed benefit and its temporary rank", () => {
    const request: ExtraEffortSpeedRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      currentRank: 4,
    };
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;

    const result = executeExtraEffortSpeed(session, request);

    expect(result.effectiveRank).toBe(5);
    expect(result.expires).toBe("start-of-next-turn");
  });

  it("exports the strength benefit and its temporary rank", () => {
    const request: ExtraEffortStrengthRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      currentRank: -2,
    };
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;

    const result = executeExtraEffortStrength(session, request);

    expect(result.effectiveRank).toBe(-1);
    expect(result.expires).toBe("start-of-next-turn");
  });
});
