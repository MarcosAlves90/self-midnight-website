import type { CharacterDocument } from "@/lib/types/character";
import { projectCharacterDefenses } from "@/modules/character-defense";
import type { D20Roller } from "@/modules/check-resolution";
import { createAfflictionStages, executeAfflictionRecoverySave, type AfflictionRecoverySchedule } from "@/modules/power-uses";
import { countModifierApplications } from "@/modules/powers";
import { applyEncounterEvent, getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import {
  applySessionEvent, getNaturalDamageRecoveryStep, getSessionActionRestriction,
  recoverNaturalDamage, type SessionState,
} from "@/modules/session-state";
import { isExhaustedCondition, isFatiguedCondition } from "@/modules/session-state/domain/condition-implications";

export type EncounterRecoverChoice = "damage" | "fatigue" | "resistance";
export type RecoverEncounterCommand = {
  type: "recover-in-conflict";
  participantId: string;
  expectedVersion: number;
} & ({ choice: "damage" | "fatigue" } | { choice: "resistance"; scheduleId: string });

export interface EncounterRecoverReceipt {
  round: number;
  choice: EncounterRecoverChoice;
  consequenceId: string;
  atVersion: number;
  resistance?: "ended" | "ongoing";
}

function highestFatigue(session: SessionState, participantId: string) {
  const row = session.participants[participantId];
  const conditions = row?.conditions ?? [];
  return conditions.find(({ conditionId }) => isExhaustedCondition(conditionId)) ??
    conditions.find(({ conditionId }) => isFatiguedCondition(conditionId));
}

const afflictionSource = ({ request }: AfflictionRecoverySchedule) =>
  `power:${request.power.id}:effect:${request.effectId}`;

export function listRecoverAfflictions(state: EncounterState, session: SessionState, participantId: string) {
  const row = session.participants[participantId];
  const schedules = (state.afflictionRecoverySchedule?.pending ?? []).filter(({ request }) => request.targetId === participantId);
  return schedules.flatMap((schedule) => {
    const source = afflictionSource(schedule);
    const conditions = row?.conditions.filter((condition) => condition.source === source) ?? [];
    if (countModifierApplications(schedule.request.power.modifiers, schedule.request.effectId, "progressiva") > 0 ||
        schedules.filter((other) => afflictionSource(other) === source).length !== 1 ||
        !conditions.length || conditions.some(({ stage }) => stage !== 1 && stage !== 2)) return [];
    return [{ schedule, label: conditions.map(({ label }) => label).join(", ") }];
  });
}

export function listEncounterRecoverChoices(state: EncounterState, session: SessionState, participantId: string): readonly EncounterRecoverChoice[] {
  if (!state.started || state.activeParticipantId !== participantId || state.surpriseRound ||
      Object.hasOwn(state.recoverUsedByParticipant ?? {}, participantId)) return [];
  const character = state.participants[participantId];
  const row = session.participants[participantId];
  const budget = state.actionsByParticipant[participantId];
  if (!character?.characterId || character.kind === "object" || row?.kind !== "character" || row.noStamina ||
      !budget?.standard || !budget.move || getSessionActionRestriction(session, participantId) === "stunned") return [];
  const damage = getNaturalDamageRecoveryStep(session, participantId);
  return [
    ...(damage.kind === "condition" || damage.kind === "penalty" ? ["damage" as const] : []),
    ...(highestFatigue(session, participantId) ? ["fatigue" as const] : []),
    ...(listRecoverAfflictions(state, session, participantId).length ? ["resistance" as const] : []),
  ];
}

/** Recover, Deluxe p.248: once per whole conflict, not per round. The damage
 * step reuses the normal damage source ordering, not any condition label. */
export function executeEncounterRecover(
  state: EncounterState, session: SessionState, version: number, command: RecoverEncounterCommand,
  sheet?: CharacterDocument, roll?: D20Roller,
): { encounter: EncounterState; session: SessionState } {
  assertEncounterMutationAllowed(state);
  const { participantId, choice } = command;
  if (!Number.isSafeInteger(version) || version < 1 || version !== command.expectedVersion)
    throw new Error("O encontro mudou. Confira Recuperar novamente.");
  if (!listEncounterRecoverChoices(state, session, participantId).includes(choice))
    throw new Error("Recuperar exige o turno inteiro, uma condição recuperável e uso único por conflito.");
  const dazed = getSessionActionRestriction(session, participantId) === "dazed";
  let next = applyEncounterEvent(state, { type: "spend-action", participantId,
    actionNature: choice === "resistance" ? "mental" : "physical", actionType: dazed ? "standard" : "full" }, session).state;
  let revised: SessionState, consequenceId: string;
  let resistance: EncounterRecoverReceipt["resistance"];
  if (choice === "damage") {
    const result = recoverNaturalDamage(session, participantId);
    const { step } = result;
    if (!result.changed || (step.kind !== "condition" && step.kind !== "penalty")) throw new Error("Não há Dano recuperável.");
    revised = result.state;
    consequenceId = step.kind === "condition" ? step.conditionInstanceId : step.modifierId;
  } else if (choice === "resistance") {
    const participant = state.participants[participantId];
    const selection = listRecoverAfflictions(state, session, participantId).find(({ schedule }) => schedule.id === command.scheduleId);
    if (!selection || !sheet || sheet.id !== participant.characterId || sheet.userId !== getEncounterParticipantUserId(participant))
      throw new Error("Escolha uma Aflição vigente e a ficha vinculada para resistir.");
    const { schedule } = selection;
    const { save } = createAfflictionStages(schedule.request.power, schedule.request.effectId, participantId, "recover-in-conflict");
    const defense = projectCharacterDefenses({ attributes: sheet.attributes, defenses: sheet.defenses, session, participantId })[save];
    if (defense.absentAbilities?.length) throw new Error("A ficha não tem a resistência necessária contra esta Aflição.");
    const outcome = executeAfflictionRecoverySave(session, { ...schedule.request,
      modifiers: [{ label: save === "vontade" ? "Vontade" : "Fortitude", value: defense.total }],
    }, roll);
    revised = outcome.session;
    consequenceId = schedule.id;
    resistance = outcome.status === "ended" ? "ended" : "ongoing";
    if (outcome.status === "ended")
      next = applyEncounterEvent(next, { type: "remove-affliction-recovery-schedules", scheduleIds: [schedule.id] }).state;
  } else {
    const fatigue = highestFatigue(session, participantId);
    if (!fatigue) throw new Error("Não há fadiga recuperável.");
    consequenceId = fatigue.id;
    revised = applySessionEvent(session, {
      type: "remove-condition", participantId, conditionInstanceId: fatigue.id,
    }).state;
    if (isExhaustedCondition(fatigue.conditionId)) revised = applySessionEvent(revised, {
      type: "apply-condition", condition: { ...fatigue, conditionId: "fatigado", label: "Fatigado" },
    }).state;
  }
  return {
    encounter: { ...next, recoverUsedByParticipant: { ...next.recoverUsedByParticipant,
      [participantId]: { round: state.round, choice, consequenceId, atVersion: version, ...(resistance ? { resistance } : {}) },
    } },
    session: { ...revised, participants: { ...revised.participants, [participantId]: {
      ...revised.participants[participantId], recoverDefenseGuard: true,
    } } },
  };
}

export function expireRecoverDefenseOnIncomingTurn(session: SessionState, participantId: string | null): SessionState {
  if (!participantId || !Object.hasOwn(session.participants, participantId)) return session;
  const row = session.participants[participantId];
  if (!row.recoverDefenseGuard) return session;
  const next = { ...row };
  delete next.recoverDefenseGuard;
  return { ...session, participants: { ...session.participants, [participantId]: next } };
}
