import type { CharacterDocument } from "@/lib/types/character";
import type { AfflictionStageResult } from "@/modules/combat-consequences/domain/apply-affliction-stage";
import { consumeEncounterAction } from "@/modules/combat-actions/domain/consume-encounter-action";
import { applyEncounterEvent, getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { countModifierApplications, getPowerEffectProfile, type Power } from "@/modules/powers";
import { createAfflictionRecoverySchedule } from "@/modules/power-uses/domain/affliction-recovery-schedule";
import { applySessionEvent, type SessionState } from "@/modules/session-state";
import { projectEncounterPowerOptions } from "./project-encounter-power-options";
import { assessDirectSpatialTarget, getDirectPowerRangeProfile } from "./spatial-target-eligibility";

export interface ReversibleAfflictionReceipt {
  actorId: string;
  targetId: string;
  powerId: string;
  conditionIds: readonly string[];
}

export function isVerifiedReversibleAffliction(power: Power): boolean {
  const compatible = new Set(["reversivel", "acurado", "distancia-aumentada", "alcance", "alcance-estendido", "alcance-diminuido"]);
  return power.effects.length === 1 && power.effects[0].id === "aflicao" &&
    power.modifiers.every(({ modifierId }) => compatible.has(modifierId)) &&
    countModifierApplications(power.modifiers, "aflicao", "reversivel") === 1;
}

export function captureReversibleAffliction(
  state: EncounterState, power: Power, actorId: string, targetId: string,
  application: AfflictionStageResult | null | undefined,
): EncounterState {
  if (!isVerifiedReversibleAffliction(power) || !application?.changed || !application.stage) return state;
  const candidates = [application.stage.condition.id, ...(application.stage.additionalConditions ?? []).map(({ id }) => id)];
  const conditionIds = application.state.participants[targetId]?.conditions
    .filter(({ id }) => candidates.includes(id)).map(({ id }) => id) ?? [];
  if (!conditionIds.length) return state;
  const owned = new Set(conditionIds);
  const receipts = (state.reversibleAfflictions ?? []).flatMap((row) => {
    const liveIds = activeConditionIds(application.state, row);
    if (row.actorId === actorId && row.targetId === targetId && row.powerId === power.id) {
      for (const id of liveIds) owned.add(id);
      return [];
    }
    // Receipt size is bounded by live conditions, not by evicting other authors' effects.
    return liveIds.length ? [{ ...row, conditionIds: liveIds }] : [];
  });
  return { ...state, reversibleAfflictions: [...receipts, { actorId, targetId, powerId: power.id, conditionIds: [...owned] }] };
}

function activeConditionIds(session: SessionState, receipt: ReversibleAfflictionReceipt) {
  const live = session.participants[receipt.targetId]?.conditions ?? [];
  return receipt.conditionIds.filter((id) => live.some((condition) => id === condition.id));
}

export function listReversibleAfflictions(state: EncounterState, session: SessionState, actorId: string, character: CharacterDocument) {
  const { powers } = projectEncounterPowerOptions(state, session, actorId, character);
  return (state.reversibleAfflictions ?? []).flatMap((receipt) => {
    if (receipt.actorId !== actorId || !activeConditionIds(session, receipt).length) return [];
    const power = powers.find(({ id }) => receipt.powerId === id);
    const target = Object.hasOwn(state.participants, receipt.targetId) ? state.participants[receipt.targetId] : undefined;
    if (!power || !target || !isVerifiedReversibleAffliction(power)) return [];
    const profile = getPowerEffectProfile(power, "aflicao");
    if (profile.range !== "perto" && profile.range !== "distancia") return [];
    const range = assessDirectSpatialTarget(state, actorId, receipt.targetId,
      getDirectPowerRangeProfile(power, { ...profile, range: profile.range }), character.advantages);
    return [{ powerId: receipt.powerId, targetId: receipt.targetId, powerName: power.name,
      targetName: target.label, available: range.status === "verified",
      ...(range.status === "verified" ? {} : { reason: range.message }) }];
  });
}

/** Deluxe p.196. Remove only exact conditions created by this actor/use. */
export function reverseAffliction(state: EncounterState, session: SessionState, actorId: string,
  character: CharacterDocument, input: { powerId: string; targetId: string }) {
  assertEncounterMutationAllowed(state);
  const actor = Object.hasOwn(state.participants, actorId) ? state.participants[actorId] : undefined;
  if (!state.started || state.activeParticipantId !== actorId || !actor || actor.characterId !== character.id ||
      getEncounterParticipantUserId(actor) !== character.userId)
    throw new Error("A reversão fica disponível para o autor no seu turno.");
  const row = (state.reversibleAfflictions ?? []).find((receipt) =>
    receipt.actorId === actorId && receipt.powerId === input.powerId && receipt.targetId === input.targetId);
  const listed = listReversibleAfflictions(state, session, actorId, character).find((entry) =>
    entry.targetId === input.targetId && entry.powerId === input.powerId);
  if (!row || !listed?.available) throw new Error(listed?.reason ?? "A Aflição do autor já não está ativa ou a fonte está indisponível.");
  const ids = activeConditionIds(session, row);
  const spent = consumeEncounterAction(state, actorId, "free", session);
  const updated = ids.reduce((current, conditionInstanceId) => applySessionEvent(current, {
    type: "remove-condition", participantId: row.targetId, conditionInstanceId,
  }).state, session);
  const power = character.powers.find(({ id }) => id === row.powerId) ??
    projectEncounterPowerOptions(state, session, actorId, character).powers.find(({ id }) => id === row.powerId)!;
  const schedule = createAfflictionRecoverySchedule({ power, actorId, targetId: row.targetId, effectId: "aflicao", modifiers: [] });
  const next = applyEncounterEvent(spent.encounter, { type: "remove-affliction-recovery-schedules", scheduleIds: [schedule.id] }).state;
  return { encounter: { ...next, reversibleAfflictions: (state.reversibleAfflictions ?? []).filter((item) => item !== row) },
    session: updated, removed: ids.length };
}
