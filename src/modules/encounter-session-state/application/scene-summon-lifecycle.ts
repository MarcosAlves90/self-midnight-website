import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { EncounterState } from "@/modules/encounter-state";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { changeEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import type { EncounterParticipant } from "@/modules/encounter-state/domain/types";
import { protectionCanTakeFreeAction } from "@/modules/power-uses/domain/maintained-protection";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import type { SessionState } from "@/modules/session-state";
import { isIncapacitatingCondition } from "@/modules/session-state/domain/condition-implications";
import type { SceneSummonSource } from "./execute-scene-summon";

export interface RetiredSceneSummon {
  readonly token: string;
  readonly casterId: string;
  readonly casterSheetId: string;
  readonly casterOwnerId: string;
  readonly powerId: string;
  readonly templateId: string;
  readonly templateOwnerId: string;
  readonly initiative: number;
  readonly initiativeTieBreak?: EncounterParticipant["initiativeTieBreak"];
  readonly canReturn: boolean;
  readonly permanentlyUnavailable?: true;
  readonly damage: number;
  readonly fatigue: number;
}

function without<T>(rows: Readonly<Record<string, T>> | undefined, key: string) {
  return rows === undefined ? undefined : Object.fromEntries(Object.entries(rows).filter(([id]) => id !== key));
}

/** Delayed applications are bound to this appearance, not to a future token
 * that happens to reuse the same id. Only known linkage fields are examined. */
function referencesToken(value: unknown, token: string, depth = 0): boolean {
  if (!value || typeof value !== "object" || depth > 4) return false;
  if (Array.isArray(value)) return value.some((entry) => referencesToken(entry, token, depth + 1));
  const row = value as Record<string, unknown>;
  for (const key of ["actorId", "attackerId", "sourceId", "sourceParticipantId", "targetId", "participantId"]) {
    if (row[key] === token) return true;
  }
  for (const key of ["targetIds", "eligibleTargetIds"]) {
    if (Array.isArray(row[key]) && row[key].includes(token)) return true;
  }
  return ["request", "schedule", "targets", "targetDefense", "target"].some((key) => referencesToken(row[key], token, depth + 1));
}

/** A reintroduced token may reuse an ID, but never inherits pending actions
 * (or stale geometry) from its previous appearance. */
export function clearDepartedTokenLinks(state: EncounterState, token: string): EncounterState {
  const next = { ...state };
  // A token ID identifies the sheet, not an unbroken stay in the scene.
  // Remove pending tactical benefits in every role at the point of departure.
  if (next.setUpFeints) {
    const remaining = next.setUpFeints.filter(({ sourceId, beneficiaryId, targetId }) =>
      sourceId !== token && beneficiaryId !== token && targetId !== token);
    if (remaining.length) next.setUpFeints = remaining;
    else delete next.setUpFeints;
  }
  if (next.redirectTricks) {
    const remaining = next.redirectTricks.filter(({ tricksterId, opponentId }) =>
      tricksterId !== token && opponentId !== token);
    if (remaining.length) next.redirectTricks = remaining;
    else delete next.redirectTricks;
  }
  const feintsBySurvivor = Object.entries(state.participants).filter(([, row]) => row.feintManeuver?.targetId === token);
  if (feintsBySurvivor.length) {
    const participants = { ...state.participants };
    for (const [id, row] of feintsBySurvivor) {
      const participant = { ...row };
      delete participant.feintManeuver;
      participants[id] = participant;
    }
    next.participants = participants;
  }
  for (const field of ["pendingSceneSummonsById", "delayedTurnsByParticipant", "completedTurnRoundByParticipant",
    "cureUseTurnByParticipant", "constructAuthorityById"] as const) {
    if (next[field]) {
      const copy = { ...next[field] };
      delete copy[token];
      Object.assign(next, { [field]: copy });
    }
  }
  if (next.minionParticipantIds) next.minionParticipantIds = next.minionParticipantIds.filter((id) => id !== token);
  if (next.perceptionBlockers) next.perceptionBlockers = next.perceptionBlockers.filter((item) => item.participantId !== token);
  if (next.directAttackVisibility) next.directAttackVisibility = next.directAttackVisibility.filter((item) => item.attackerId !== token && item.targetId !== token);
  for (const field of ["homingAttackSchedule", "homingMultiTargetDamageSchedule", "homingMultiTargetAfflictionSchedule",
    "homingMultiTargetWeakenSchedule", "secondaryEffectSchedule", "afflictionRecoverySchedule",
    "progressiveAfflictionSchedule", "progressiveWeakenSchedule", "progressiveSimultaneousWeakenSchedule"] as const) {
    const schedule = next[field];
    if (schedule) Object.assign(next, { [field]: { ...schedule,
      pending: schedule.pending.filter((row) => !referencesToken(row, token)) } });
  }
  const triggers = Object.entries(next.reactionTriggersById ?? {}).filter(([, row]) =>
    row.participantId === token || row.sourceParticipantId === token).map(([id]) => id);
  if (triggers.length) next.reactionTriggersById = Object.fromEntries(
    Object.entries(next.reactionTriggersById ?? {}).filter(([id]) => !triggers.includes(id)));
  if (next.reactionDispatchesById) next.reactionDispatchesById = Object.fromEntries(
    Object.entries(next.reactionDispatchesById).filter(([, row]) => row.actorId !== token && !triggers.includes(row.triggerId)));
  return next;
}

function linkedNpc(state: EncounterState, source: SceneSummonSource) {
  const entry = Object.hasOwn(state.participants, source.token) ? state.participants[source.token] : undefined;
  if (!source.token.startsWith("scene-summon:") || entry?.kind === "object" || !entry?.characterId ||
      !entry.npcCampaignId || !entry.userId || entry.id !== source.token) return;
  return entry;
}

export function retireSceneSummon(
  incoming: EncounterState, session: SessionState, link: SceneSummonSource, incapacitated: boolean,
): { encounter: EncounterState; session: SessionState } {
  const npc = linkedNpc(incoming, link);
  const row = session.participants[link.token];
  if (!npc?.characterId || !npc.userId || row?.kind !== "character") return { encounter: incoming, session };
  let state = incoming;
  const token = link.token;
  for (const caster of Object.values(state.participants)) {
    if (caster.grabHold && (caster.id === token || caster.grabHold.targetId === token))
      state = changeEncounterGrabHold(state, caster.id, null);
  }

  const current = state.retiredSceneSummons ?? [];
  const saved = current.find((item) => item.token === token);
  const terminal = row.conditions.some(({ conditionId }) => conditionId === "morto" || conditionId === "dead");
  const history: RetiredSceneSummon = saved ?? {
    token, casterId: link.casterId, casterSheetId: link.casterSheetId, casterOwnerId: link.casterOwnerId,
    powerId: link.powerId, templateId: npc.characterId, templateOwnerId: npc.userId,
    initiative: npc.initiative, ...(npc.initiativeTieBreak ? { initiativeTieBreak: npc.initiativeTieBreak } : {}),
    canReturn: !incapacitated && !terminal, damage: row.damage, fatigue: row.fatigue,
    ...(terminal ? { permanentlyUnavailable: true } : {}),
  };
  if (state.activeParticipantId === token) {
    // A turn already in progress may own pending reactions; keep the slot
    // only until it advances, without a visible position or action budget.
    const hidden = { ...state.participants[token] };
    delete hidden.position;
    return { encounter: { ...state, participants: { ...state.participants, [token]: hidden },
      actionsByParticipant: { ...state.actionsByParticipant, [token]: { move: 0, standard: 0, free: 0 } },
      pendingSceneSummonsById: { ...state.pendingSceneSummonsById, [token]: Number.MAX_SAFE_INTEGER },
      sceneSummons: (state.sceneSummons ?? []).map((item) => item.token === token ? { ...item, retiring: true } : item),
      retiredSceneSummons: [...current.filter((item) => item.token !== token), history],
    }, session };
  }
  const next: EncounterState = { ...state,
    participants: without(state.participants, token)!,
    initiativeOrder: state.initiativeOrder.filter((id) => id !== token),
    actionsByParticipant: without(state.actionsByParticipant, token)!,
    sceneSummons: (state.sceneSummons ?? []).filter((item) => item.token !== token),
    retiredSceneSummons: [...current.filter((item) => item.token !== token), history],
  };
  return { encounter: clearDepartedTokenLinks(next, token), session: { ...session, participants: without(session.participants, token)! } };
}

export function reconcileSceneSummons(
  state: EncounterState, session: SessionState, completed?: { participantId: string; round: number },
): { encounter: EncounterState; session: SessionState } {
  let next = { encounter: state, session };
  for (const link of state.sceneSummons ?? []) {
    const npc = linkedNpc(next.encounter, link);
    const caster = Object.hasOwn(next.encounter.participants, link.casterId) ? next.encounter.participants[link.casterId] : undefined;
    const stillBound = caster?.characterId === link.casterSheetId && getEncounterParticipantUserId(caster) === link.casterOwnerId;
    const finalTurn = completed?.participantId === link.casterId ? completed.round : next.encounter.completedTurnRoundByParticipant?.[link.casterId];
    const hidden = next.session.participants[link.token]?.conditions.some((condition) =>
      isIncapacitatingCondition(condition.conditionId) || condition.conditionId === "morto" || condition.conditionId === "dead") ?? false;
    if (npc && (link.retiring || hidden || !state.started || !stillBound ||
        (finalTurn !== undefined && finalTurn > link.maintainedRound) ||
        state.round > link.maintainedRound + 1 || !protectionCanTakeFreeAction(next.session, link.casterId) ||
        !isEncounterDevicePowerAvailable(next.encounter, next.session, link.casterId, link.powerId) ||
        hasSuppressedActivePower(next.encounter.nullifySuppressions, link.casterId, link.powerId))) {
      next = retireSceneSummon(next.encounter, next.session, link, hidden);
    }
  }
  return next;
}


/** This is a referee confirmation of ordinary full recovery, not a heal,
 * resurrection or a free respawn. The route requires current encounter GM. */
export function confirmRetiredSummonRecovery(
  state: EncounterState, token: string, confirmed: boolean,
): EncounterState {
  const row = state.retiredSceneSummons?.find((item) => item.token === token);
  if (confirmed !== true || !row || row.canReturn || row.permanentlyUnavailable || Object.hasOwn(state.participants, token))
    throw new Error("A recuperação completa desse capanga não pode ser confirmada.");
  return { ...state, retiredSceneSummons: state.retiredSceneSummons?.map((item) => item.token === token
    ? { ...item, canReturn: true, damage: 0, fatigue: 0 } : item) };
}
