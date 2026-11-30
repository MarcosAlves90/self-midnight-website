import { expect, it, vi } from "vitest";
import { applyAfflictionStage } from "@/modules/combat-consequences";
import { resolveSavingThrow } from "@/modules/combat-resolution";
import { createAfflictionStages } from "@/modules/power-uses";
import { projectCharacterDefenses } from "@/modules/character-defense";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { EFFECTS } from "@/lib/powers/effects";
import type { Power } from "@/modules/powers";
import { createAfflictionRecoverySchedule } from "@/modules/power-uses/domain/affliction-recovery-schedule";
import { applySessionEvent, type SessionState } from "@/modules/session-state";
import { advanceEncounterTurn, settleEncounterAfterDelay } from "../domain/advance-encounter-turn";
import { executeExtraEffortAfflictionResistance, getExtraEffortAfflictionResistanceOptions } from "./execute-extra-effort-affliction-resistance";
import { resistanceCharacter, resistanceFixture } from "./extra-effort-resistance.fixture";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { executeEncounterRecover, listEncounterRecoverChoices, listRecoverAfflictions } from "./execute-encounter-recover";

const command = { type: "recover-in-conflict", participantId: "actor", expectedVersion: 4 } as const;

function add(session: SessionState, id: string, conditionId: string, source?: string, stage?: number) {
  return applySessionEvent(session, { type: "apply-condition", condition: {
    id, participantId: "actor", conditionId, label: conditionId, components: ["condition"],
    ...(source ? { source } : {}), ...(stage ? { stage } : {}),
  } }).state;
}

it("removes exactly one highest genuine Damage level, uses the whole turn, and persists one use", () => {
  const { encounter, session: original } = disarmFixture();
  const session = add(add(add(original, "dazed", "tonto", "damage-resistance"),
    "staggered", "abatido", "damage-resistance"), "different", "tonto", "power:other");
  const result = executeEncounterRecover(encounter, session, 4, { ...command, choice: "damage" });
  expect(result.session.participants.actor.conditions.map(({ id }) => id)).toEqual(["dazed", "different"]);
  expect(result.encounter.actionsByParticipant.actor).toMatchObject({ standard: 0, move: 0 });
  expect(result.encounter.recoverUsedByParticipant?.actor).toMatchObject({ choice: "damage", consequenceId: "staggered", round: 1 });
  const reloaded = JSON.parse(JSON.stringify(result.encounter)) as typeof encounter;
  const next = { ...reloaded, round: 4, actionsByParticipant: { ...reloaded.actionsByParticipant, actor: { standard: 1 as const, move: 1 as const, free: 1 as const } }};
  expect(listEncounterRecoverChoices(next, result.session, "actor")).toEqual([]);
});

it("decreases only the worst fatigue source and adds two to Dodge and Parry until the user's next turn", () => {
  const { actor, encounter, session: original } = disarmFixture();
  const session = add(add(original, "little", "fatigado", "outside"), "complete", "exausto", "effort");
  const result = executeEncounterRecover(encounter, session, 4, { ...command, choice: "fatigue" });
  expect(result.session.participants.actor.conditions.map(({ id, conditionId, source }) => ({ id, conditionId, source })))
    .toEqual([{ id: "little", conditionId: "fatigado", source: "outside" }, { id: "complete", conditionId: "fatigado", source: "effort" }]);
  const project = (input: SessionState) => projectCharacterDefenses({
    attributes: actor.attributes, defenses: actor.defenses, participantId: "actor", session: input,
  });
  const after = project(result.session), before = project(session);
  expect(after.aparar.total - before.aparar.total).toBe(2);
  expect(after.esquiva.total - before.esquiva.total).toBe(2);
  expect(after.vontade.total).toBe(before.vontade.total);
  let next = advanceEncounterTurn(result.encounter, result.session);
  expect(next.encounter.activeParticipantId).not.toBe("actor");
  expect(next.session.participants.actor.recoverDefenseGuard).toBe(true);
  for (let count = 0; next.encounter.activeParticipantId !== "actor" && count < 6; count++)
    next = advanceEncounterTurn(next.encounter, next.session);
  expect(next.encounter.activeParticipantId).toBe("actor");
  expect(next.session.participants.actor.recoverDefenseGuard).toBeUndefined();
  expect(settleEncounterAfterDelay({ ...result.encounter, activeParticipantId: "actor", round: 2 },
    result.session)?.participants.actor.recoverDefenseGuard).toBeUndefined();
});

it("rejects stale, already-spent, surprise and unable actors without removing conditions", () => {
  const { encounter, session } = disarmFixture();
  const fatigued = add(session, "fatigue", "fatigado");
  const attempt = () => executeEncounterRecover(encounter, fatigued, 5, { ...command, choice: "fatigue" });
  expect(attempt).toThrow(/mudou/);
  const moved = applyEncounterEvent(encounter, { type: "spend-action", participantId: "actor", actionType: "move" }, fatigued).state;
  expect(() => executeEncounterRecover(moved, fatigued, 4, { ...command, choice: "fatigue" })).toThrow(/inteiro/);
  expect(listEncounterRecoverChoices({ ...encounter, surpriseRound: { actingIds: ["actor"] } }, fatigued, "actor")).toEqual([]);
  expect(listEncounterRecoverChoices(encounter, add(fatigued, "stun", "atordoado"), "actor")).toEqual([]);
  expect(listEncounterRecoverChoices(moved, add(fatigued, "dazed", "tonto"), "actor")).toEqual([]);
  expect(fatigued.participants.actor.conditions.map(({ id }) => id)).toEqual(["fatigue"]);
});

function againstAffliction() {
  const f = disarmFixture();
  const power: Power = { id: "bruise", name: "Pressão", rank: 3, descriptors: ["pressão"], modifiers: [],
    effects: EFFECTS.filter(({ id }) => id === "aflicao"),
    effectOptions: { aflicao: { resistance: "fortitude", stages: ["tonto", "atordoado", "incapacitado"] } } };
  const schedule = createAfflictionRecoverySchedule({
    actorId: "holder", targetId: "actor", power, effectId: "aflicao", modifiers: [],
    difficulty: { kind: "cd", value: 13, label: "CD" },
  });
  const encounter = { ...f.encounter, afflictionRecoverySchedule: { pending: [schedule] } };
  const session = add(add(f.session, "ongoing", "tonto", "power:bruise:effect:aflicao", 1),
    "independent", "tonto", "power:independent", 1);
  return { ...f, encounter, session, schedule };
}

it.each([1, 20])("takes an extra native Affliction save without paying Extra Effort (die=%d)", (value) => {
  const { actor, encounter, session, schedule } = againstAffliction();
  const roll = vi.fn(() => value);
  const submitted = { ...command, choice: "resistance", scheduleId: schedule.id } as const;
  const result = executeEncounterRecover(encounter, session, 4, submitted, actor, roll);
  expect(roll).toHaveBeenCalledTimes(1);
  expect(result.session.participants.actor.extraEffort).toEqual(session.participants.actor.extraEffort);
  expect(result.session.participants.actor.conditions.some(({ id }) => id === "independent")).toBe(true);
  expect(result.encounter.afflictionRecoverySchedule?.pending.length ?? 0).toBe(value === 20 ? 0 : 1);
  expect(result.encounter.recoverUsedByParticipant?.actor.resistance).toBe(value === 20 ? "ended" : "ongoing");
  expect(() => executeEncounterRecover(encounter, session, 4, { ...submitted, scheduleId: "unbound" }, actor, roll)).toThrow();
  expect(roll).toHaveBeenCalledTimes(1);
});

it("does not offer a legacy Progressive schedule that the ordinary save cannot resolve", () => {
  const { actor, session, encounter, schedule } = againstAffliction();
  const modified = createAfflictionRecoverySchedule({
    ...schedule.request,
    power: { ...schedule.request.power, modifiers: [{
      id: "progressive", modifierId: "progressiva",
      modifier: { id: "progressiva", name: "Progressiva", type: "extra",
        costPerRank: 2, appliesTo: ["aflicao"], description: "Progressão em ciclo próprio" },
    }] },
  });
  const state = { ...encounter, afflictionRecoverySchedule: { pending: [modified] } };
  const roll = vi.fn(() => 20);
  expect(listRecoverAfflictions(state, session, "actor")).toEqual([]);
  expect(listEncounterRecoverChoices(state, session, "actor")).not.toContain("resistance");
  expect(() => executeEncounterRecover(state, session, 4,
    { ...command, choice: "resistance", scheduleId: modified.id }, actor, roll)).toThrow();
  expect(roll).not.toHaveBeenCalled();
});

it.each(["compelled", "controlled"] as const)("does not turn Recover into voluntary resistance under %s", (kind) => {
  let { state, session: original } = resistanceFixture(false, false);
  const participantId = "target";
  const condition = original!.participants.target.conditions[0];
  const schedule = state.afflictionRecoverySchedule!.pending[0];
  let session = applySessionEvent(original!, {
    type: "remove-condition", participantId, conditionInstanceId: condition.id,
  }).state;
  if (kind === "compelled") {
    session = applySessionEvent(session, {
      type: "apply-condition", condition: { ...condition, conditionId: kind, stage: 2 },
    }).state;
  } else {
    const power = { ...schedule.request.power, effectOptions: { aflicao: {
      ...schedule.request.power.effectOptions?.aflicao, aflicaoGrau3: "controlado",
    } } };
    const { stages } = createAfflictionStages(power, "aflicao", participantId, "recover-control-test");
    const failed = resolveSavingThrow({ attackerId: "caster", targetId: participantId, effectId: "aflicao", save: "vontade",
      modifiers: [], difficulty: { label: "CD", kind: "cd", value: 16 } }, () => 1);
    session = applyAfflictionStage(session, failed, stages, { resistanceDescriptors: power.descriptors }).state;
    state = applyEncounterEvent(state, { type: "remove-affliction-recovery-schedules", scheduleIds: [schedule.id] }).state;
  }
  session = applySessionEvent(session, { type: "apply-condition", condition: {
    id: "unrelated-fatigue", participantId, conditionId: "fatigado", label: "Fatigado", components: ["condition"], source: "outside",
  } }).state;
  const fatigue = { ...command, participantId, choice: "fatigue" } as const;
  const roll = vi.fn(() => 20);
  const before = structuredClone({ state, session });
  expect(() => executeEncounterRecover(state, session, 4, fatigue, resistanceCharacter(), roll)).toThrow(/Ação imposta/);
  if (kind === "compelled")
    expect(() => executeEncounterRecover(state, session, 4, {
      ...command, participantId, choice: "resistance", scheduleId: schedule.id,
    }, resistanceCharacter(), roll)).toThrow(/Ação imposta/);
  expect(roll).not.toHaveBeenCalled();
  expect({ state, session }).toEqual(before);
  const option = getExtraEffortAfflictionResistanceOptions(state, session, participantId)[0]!;
  const freed = executeExtraEffortAfflictionResistance(state, session,
    { participantId, scheduleId: option.id }, resistanceCharacter(), roll);
  expect(roll).toHaveBeenCalledOnce();
  expect(freed.encounter.actionsByParticipant.target).toEqual(state.actionsByParticipant.target);
  expect(freed.session.participants.target.conditions.some(({ id }) => id === "unrelated-fatigue")).toBe(true);
  const recovered = executeEncounterRecover(freed.encounter, freed.session, 4, fatigue);
  expect(recovered.session.participants.target.recoverDefenseGuard).toBe(true);
  expect(recovered.session.participants.target.conditions.some(({ id }) => id === "unrelated-fatigue")).toBe(false);
  expect(() => executeEncounterRecover(recovered.encounter, recovered.session, 4, fatigue)).toThrow();
});
