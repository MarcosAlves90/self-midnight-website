import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import type { EncounterState } from "@/modules/encounter-state";
import type { ConditionInstance, SessionState } from "@/modules/session-state";
import { protectionCanTakeFreeAction } from "./maintained-protection";
import { hasSuppressedActivePower } from "./nullify-suppression-ledger";

export type SensoryDefenseWindow = Readonly<{ powerId: string; maintainedRound: number }>;
const marker = "sustained-sensory-defense";

/** Only the posture is shared. Its origin, sense and observations are private. */
export function setSensoryDefenseWindow(
  session: SessionState, actorId: string, window?: SensoryDefenseWindow,
): SessionState {
  const actor = Object.hasOwn(session.participants, actorId) ? session.participants[actorId] : undefined;
  if (!actor || actor.kind !== "character") return session;
  const previous = actor.activeSensoryDefense;
  if (!window && !previous) return session;
  const id = marker + ":" + actorId;
  const other = actor.conditions.filter((row) => row.id !== id || row.source !== marker);
  const vulnerable: ConditionInstance = {
    id, participantId: actorId, conditionId: "vulneravel", label: "Vulnerável", components: ["condition"], source: marker,
  };
  if (window && previous?.powerId === window.powerId && previous.maintainedRound === window.maintainedRound &&
      actor.conditions.length === other.length + 1) return session;
  const updated = { ...actor, conditions: window ? [...other, vulnerable] : other };
  if (window) updated.activeSensoryDefense = { ...window };
  else delete updated.activeSensoryDefense;
  return { ...session, participants: { ...session.participants, [actorId]: updated } };
}

export function reconcileSensoryDefenseWindows(
  encounter: EncounterState, session: SessionState, ended?: { participantId: string; round: number },
): SessionState {
  let next = session;
  for (const [actorId, actor] of Object.entries(session.participants)) {
    const active = actor.activeSensoryDefense;
    if (!active) continue;
    const history = encounter.completedTurnRoundByParticipant;
    const last = ended?.participantId === actorId ? ended.round :
      history && Object.hasOwn(history, actorId) ? history[actorId] : undefined;
    if (!encounter.started || !Object.hasOwn(encounter.participants, actorId) ||
        !Number.isSafeInteger(active.maintainedRound) || active.maintainedRound < 1 ||
        encounter.round < active.maintainedRound || encounter.round > active.maintainedRound + 1 ||
        (last !== undefined && last > active.maintainedRound) ||
        !protectionCanTakeFreeAction(session, actorId) ||
        !isEncounterDevicePowerAvailable(encounter, session, actorId, active.powerId) ||
        hasSuppressedActivePower(encounter.nullifySuppressions, actorId, active.powerId)) {
      next = setSensoryDefenseWindow(next, actorId);
    } else next = setSensoryDefenseWindow(next, actorId, active);
  }
  return next;
}
