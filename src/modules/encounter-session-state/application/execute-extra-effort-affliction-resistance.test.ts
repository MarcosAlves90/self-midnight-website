import { describe, expect, it, vi } from "vitest";
import { applySessionEvent } from "@/modules/session-state";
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
