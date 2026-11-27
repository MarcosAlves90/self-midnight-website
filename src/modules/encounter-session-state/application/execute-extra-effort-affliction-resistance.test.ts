import { assertEncounterEventAuthorized } from "@/modules/encounter-state/application/encounter-event-policy";
import { applyAfflictionStage } from "@/modules/combat-consequences";
import { resolveSavingThrow } from "@/modules/combat-resolution";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { createAfflictionStages } from "@/modules/power-uses";
import { describe, expect, it, vi } from "vitest";
import { applySessionEvent, startExtraEffortResistanceFatigue } from "@/modules/session-state";
import { advanceEncounterTurn } from "../domain/advance-encounter-turn";
import {
  executeExtraEffortAfflictionResistance,
  getExtraEffortAfflictionResistanceOptions,
} from "./execute-extra-effort-affliction-resistance";
import {
  resistanceCommand,
  resistanceFixture,
  resistanceCharacter,
} from "./extra-effort-resistance.fixture";

describe("immediate Extra Effort resistance against ordinary ongoing Affliction", () => {
  it("removes only the selected effect, spends no standard/move action and applies fatigue at the next own turn", () => {
    const { state, session } = resistanceFixture();
    const unrelated = applySessionEvent(session!, {
      type: "apply-condition",
      condition: {
        id: "other",
        participantId: "target",
        conditionId: "vulnerable",
        label: "Vulnerável",
        components: ["condition"],
        source: "other",
      },
    }).state;
    const roll = vi.fn(() => 20);
    const result = executeExtraEffortAfflictionResistance(
      state,
      unrelated,
      resistanceCommand,
      resistanceCharacter(),
      roll,
    );
    expect(roll).toHaveBeenCalledTimes(1);
    expect(result.encounter.actionsByParticipant.target).toEqual(
      state.actionsByParticipant.target,
    );
    expect(result.encounter.afflictionRecoverySchedule?.pending).toEqual([]);
    expect(
      result.session.participants.target.conditions.map(({ id }) => id),
    ).toEqual(["other"]);
    expect(result.session.participants.target.extraEffort).toEqual({
      usedTurnKey: "1:target",
      pendingFatigue: 1,
    });
    expect(result.session.participants.target.fatigue).toBe(0);
    const next = advanceEncounterTurn(result.encounter, result.session);
    expect(next.session.participants.target.fatigue).toBe(0);
    const own = advanceEncounterTurn(next.encounter, next.session);
    expect(own.session.participants.target.fatigue).toBe(1);
  });

  it("a failed save preserves ordinary recovery and consumes shared effort once", () => {
    const { state, session } = resistanceFixture();
    const result = executeExtraEffortAfflictionResistance(
      state,
      session!,
      resistanceCommand,
      resistanceCharacter(),
      () => 1,
    );
    expect(result.encounter.afflictionRecoverySchedule?.pending).toHaveLength(
      1,
    );
    expect(result.session.participants.target.conditions).toHaveLength(1);
    const secondRoll = vi.fn(() => 20);
    expect(() =>
      executeExtraEffortAfflictionResistance(
        result.encounter,
        result.session,
        resistanceCommand,
        resistanceCharacter(),
        secondRoll,
      ),
    ).toThrow();
    expect(secondRoll).not.toHaveBeenCalled();
    const normal = vi.fn(() => 20);
    const ended = advanceEncounterTurn(result.encounter, result.session, {
      rollAfflictionRecovery: normal,
    });
    expect(normal).toHaveBeenCalledTimes(1);
    expect(ended.session.participants.target.conditions).toHaveLength(0);
  });

  it.each(["compelled", "controlled", "stunned"])(
    "leaves unsupported %s unchanged without rolling",
    (conditionId) => {
      const { state, session } = resistanceFixture();
      const blocked = applySessionEvent(session!, {
        type: "apply-condition",
        condition: {
          id: "blocker",
          participantId: "target",
          conditionId,
          label: conditionId,
          components: ["condition"],
          source: "other",
        },
      }).state;
      const roll = vi.fn(() => 20);
      expect(
        getExtraEffortAfflictionResistanceOptions(state, blocked, "target"),
      ).toEqual([]);
      expect(() =>
        executeExtraEffortAfflictionResistance(
          state,
          blocked,
          resistanceCommand,
          resistanceCharacter(),
          roll,
        ),
      ).toThrow();
      expect(roll).not.toHaveBeenCalled();
      expect(blocked.participants.target.extraEffort.pendingFatigue).toBe(0);
    },
  );

  it("allows resisting the actual Compelled source and applies overdue fatigue only after control ends", () => {
    const { state, session } = resistanceFixture();
    const target = session!.participants.target;
    const original = target.conditions[0];
    const compelled = applySessionEvent(
      applySessionEvent(session!, {
        type: "remove-condition",
        participantId: "target",
        conditionInstanceId: original.id,
      }).state,
      {
        type: "apply-condition",
        condition: { ...original, conditionId: "compelled", label: "Compulsao", stage: 2 },
      },
    ).state;
    const result = executeExtraEffortAfflictionResistance(
      state, compelled, resistanceCommand, resistanceCharacter(), () => 1,
    );
    expect(result.session.participants.target.fatigue).toBe(0);
    expect(result.session.participants.target.extraEffort).toEqual({
      usedTurnKey: "1:target",
      pendingFatigue: 0,
      deferredResistance: [{ source: original.source, due: false }],
    });
    const next = advanceEncounterTurn(result.encounter, result.session, {
      rollAfflictionRecovery: () => 1,
    });
    const own = advanceEncounterTurn(next.encounter, next.session);
    expect(own.session.participants.target.fatigue).toBe(0);
    expect(own.session.participants.target.extraEffort.deferredResistance).toEqual([
      { source: original.source, due: true },
    ]);
    const stored = JSON.parse(JSON.stringify(own.session)) as typeof own.session;
    const freed = applySessionEvent(stored, {
      type: "remove-condition",
      participantId: "target",
      conditionInstanceId: original.id,
    }).state;
    expect(freed.participants.target.fatigue).toBe(1);
    expect(freed.participants.target.extraEffort.deferredResistance).toBeUndefined();
    expect(freed.participants.target.conditions.map((condition) => condition.conditionId))
      .toEqual(["fatigado"]);
  });

  it("fails before rolling for a forged or other target schedule and when another benefit spent this turn", () => {
    const { state, session } = resistanceFixture();
    const roll = vi.fn(() => 20);
    expect(() =>
      executeExtraEffortAfflictionResistance(
        state,
        session!,
        { ...resistanceCommand, scheduleId: "forged" },
        resistanceCharacter(),
        roll,
      ),
    ).toThrow();
    expect(() =>
      executeExtraEffortAfflictionResistance(
        state,
        session!,
        { ...resistanceCommand, participantId: "caster" },
        resistanceCharacter(),
        roll,
      ),
    ).toThrow();
    const spent = applySessionEvent(session!, {
      type: "use-extra-effort",
      participantId: "target",
      turnKey: "1:target",
      benefit: "action",
    }).state;
    expect(() =>
      executeExtraEffortAfflictionResistance(
        state,
        spent,
        resistanceCommand,
        resistanceCharacter(),
        roll,
      ),
    ).toThrow();
    expect(roll).not.toHaveBeenCalled();
  });
});

it("adds the live Will rank and current penalty exactly once; rejects a changed owner or absent Will", () => {
  const { state, session } = resistanceFixture();
  const penalty = applySessionEvent(session!, {
    type: "apply-condition",
    condition: {
      id: "impaired",
      participantId: "target",
      conditionId: "impaired",
      label: "Prejudicado",
      components: ["condition"],
      source: "another",
    },
  }).state;
  const sheet = resistanceCharacter(2);
  const attempt = (die: number) =>
    executeExtraEffortAfflictionResistance(
      state,
      penalty,
      resistanceCommand,
      sheet,
      () => die,
    );
  expect(
    attempt(14).encounter.afflictionRecoverySchedule?.pending,
  ).toHaveLength(1);
  expect(
    attempt(15).encounter.afflictionRecoverySchedule?.pending,
  ).toHaveLength(0);
  const noRoll = vi.fn(() => 20);
  expect(() =>
    executeExtraEffortAfflictionResistance(
      state,
      penalty,
      resistanceCommand,
      { ...sheet, userId: "other" },
      noRoll,
    ),
  ).toThrow();
  const absent = resistanceFixture(true);
  expect(() =>
    executeExtraEffortAfflictionResistance(
      absent.state,
      absent.session!,
      resistanceCommand,
      sheet,
      noRoll,
    ),
  ).toThrow();
  expect(noRoll).not.toHaveBeenCalled();
});

describe("Extra Effort against a committed third-degree Control", () => {
  function controlled(fromCompelled = false) {
    const { session, state } = resistanceFixture();
    const old = state.afflictionRecoverySchedule!.pending[0];
    const power = {
      ...old.request.power,
      effectOptions: {
        ...old.request.power.effectOptions,
        aflicao: { ...old.request.power.effectOptions?.aflicao, aflicaoGrau3: "controlado" },
      },
    };
    const { stages } = createAfflictionStages(power, "aflicao", "target", "verified");
    const save = resolveSavingThrow({
      attackerId: "caster",
      targetId: "target",
      effectId: "aflicao",
      save: "vontade",
      modifiers: [],
      difficulty: { label: "CD", kind: "cd", value: 16 },
    }, () => 1);
    let before = session!;
    if (fromCompelled) {
      const previous = before.participants.target.conditions[0];
      before = applySessionEvent(before, {
        type: "remove-condition", participantId: "target", conditionInstanceId: previous.id,
      }).state;
      before = applySessionEvent(before, {
        type: "apply-condition", condition: { ...previous, stage: 2, conditionId: "compelled" },
      }).state;
      before = applySessionEvent(before, {
        type: "use-extra-effort", participantId: "target", benefit: "save",
        turnKey: "0:target", deferResistanceFatigueBySource: previous.source,
      }).state;
      before = startExtraEffortResistanceFatigue(before, "target", false).state;
    }
    const affliction = applyAfflictionStage(before, save, stages, {
      resistanceDescriptors: power.descriptors,
    });
    const encounter = applyEncounterEvent(state, {
      type: "remove-affliction-recovery-schedules", scheduleIds: [old.id],
    }).state;
    return { encounter, session: affliction.state };
  }

  it("uses the committed CD, preserves legacy ordinary recovery, and charges only the additional attempt", () => {
    const { encounter, session } = controlled();
    const candidate = getExtraEffortAfflictionResistanceOptions(encounter, session, "target")[0];
    expect(candidate).toMatchObject({ id: "control-affliction:verified:degree-3", defersFatigue: true });
    const command = { ...resistanceCommand, scheduleId: candidate.id };
    const failed = executeExtraEffortAfflictionResistance(
      encounter, session, command, resistanceCharacter(), () => 15,
    );
    expect(failed.session.participants.target.conditions[0].conditionId).toBe("controlado");
    const ordinaryRecovery = vi.fn(() => 20);
    const next = advanceEncounterTurn(failed.encounter, failed.session, { rollAfflictionRecovery: ordinaryRecovery });
    expect(ordinaryRecovery).not.toHaveBeenCalled();
    expect(next.session.participants.target.conditions[0].conditionId).toBe("controlado");

    const won = executeExtraEffortAfflictionResistance(
      encounter, session, command, resistanceCharacter(), () => 16,
    );
    expect(won.session.participants.target.conditions).toEqual([]);
    expect(won.session.participants.target.extraEffort).toMatchObject({
      pendingFatigue: 0, deferredResistance: [{ due: false }],
    });
    const caster = advanceEncounterTurn(won.encounter, won.session);
    const own = advanceEncounterTurn(caster.encounter, caster.session);
    expect(own.session.participants.target.fatigue).toBe(1);
  });

  it("lets only the owner elect a Hero Point and charges exactly once at their next turn", () => {
    const { encounter, session } = controlled();
    const candidate = getExtraEffortAfflictionResistanceOptions(encounter, session, "target")[0];
    const won = executeExtraEffortAfflictionResistance(encounter, session,
      { ...resistanceCommand, scheduleId: candidate.id }, resistanceCharacter(), () => 20);
    const elect = {
      type: "set-extra-effort-fatigue-recovery" as const,
      participantId: "target", enabled: true, expectedVersion: 4,
    };
    const authorization = {
      isAdministrator: true, adminId: "gm", participantUserIds: ["owner-1", "caster-1"],
      state: won.encounter, event: elect,
    };
    expect(() => assertEncounterEventAuthorized({ ...authorization, actorId: "gm" })).toThrow();
    expect(() => assertEncounterEventAuthorized({ ...authorization, actorId: "caster-1" })).toThrow();
    expect(() => assertEncounterEventAuthorized({ ...authorization, actorId: "owner-1" })).not.toThrow();
    const elected = applySessionEvent(won.session, elect).state;
    expect(elected.participants.target.heroPoints).toBe(1);
    expect(applySessionEvent(elected, elect).changed).toBe(false);
    const caster = advanceEncounterTurn(won.encounter, elected);
    expect(caster.session.participants.target.heroPoints).toBe(1);
    const own = advanceEncounterTurn(caster.encounter, caster.session);
    expect(own.session.participants.target).toMatchObject({ heroPoints: 0, fatigue: 0 });
    expect(own.session.participants.target.extraEffort.useHeroPointForFatigue).toBeUndefined();
    expect(own.session.participants.target.extraEffort.deferredResistance).toBeUndefined();
  });

  it("does not prevent combat from advancing if the elected point was spent elsewhere", () => {
    const { encounter, session } = controlled();
    const candidate = getExtraEffortAfflictionResistanceOptions(encounter, session, "target")[0];
    const won = executeExtraEffortAfflictionResistance(encounter, session,
      { ...resistanceCommand, scheduleId: candidate.id }, resistanceCharacter(), () => 20);
    const elected = applySessionEvent(won.session, {
      type: "set-extra-effort-fatigue-recovery", participantId: "target", enabled: true,
    }).state;
    const spent = applySessionEvent(elected, {
      type: "spend-hero-point", participantId: "target", purpose: "recovery",
    }).state;
    const caster = advanceEncounterTurn(won.encounter, spent);
    const own = advanceEncounterTurn(caster.encounter, caster.session);
    expect(own.session.participants.target).toMatchObject({ heroPoints: 0, fatigue: 1 });
    expect(own.session.participants.target.extraEffort.useHeroPointForFatigue).toBeUndefined();
  });

  it("does not release fatigue during replacement of the same control source", () => {
    const { session } = controlled(true);
    const target = session.participants.target;
    expect(target.fatigue).toBe(0);
    expect(target.extraEffort.deferredResistance).toMatchObject([{ due: true }]);
    expect(target.conditions[0].conditionId).toBe("controlado");
    const freed = applySessionEvent(session, {
      type: "remove-condition", participantId: "target", conditionInstanceId: target.conditions[0].id,
    }).state;
    expect(freed.participants.target.fatigue).toBe(1);
  });

  it("does not guess a legacy Control DC with no committed metadata", () => {
    const { encounter, session } = controlled();
    const target = session.participants.target;
    const legacy = {
      ...session,
      participants: {
        ...session.participants,
        target: {
          ...target,
          conditions: target.conditions.map((condition) => {
            const copy = { ...condition };
            delete copy.controlAfflictionResistance;
            return copy;
          }),
        },
      },
    };
    expect(getExtraEffortAfflictionResistanceOptions(encounter, legacy, "target")).toEqual([]);
  });
});
