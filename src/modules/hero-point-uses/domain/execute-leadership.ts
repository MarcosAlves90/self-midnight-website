import type { AdvantageInstance } from "@/modules/advantages";
import {
  FORTUNE_ADVANTAGES,
  isLeadershipConditionId,
} from "@/modules/advantages/domain/fortune-advantage-profile";
import { applyEncounterEvent, type EncounterState } from "@/modules/encounter-state";
import { applySessionEvent, getSessionAwareness, type SessionState } from "@/modules/session-state";

export interface LeadershipRequest {
  actorId: string;
  allyId: string;
  conditionInstanceId: string;
}

interface LeadershipContext {
  actorAdvantages: readonly AdvantageInstance[];
  /** Must be positively adjudicated by the authenticated GM, not inferred from the map. */
  alliedInteractionConfirmed: boolean;
}

/** Deluxe Handbook pp. 138–139. Select the single condition before charging the leader. */
export function executeLeadership(
  encounter: EncounterState,
  session: SessionState,
  request: LeadershipRequest,
  context: LeadershipContext,
) {
  const { actorId, allyId, conditionInstanceId } = request;
  const actor = session.participants[actorId];
  const ally = session.participants[allyId];
  if (
    !encounter.started || encounter.activeParticipantId !== actorId ||
    !Object.hasOwn(encounter.participants, actorId) || !Object.hasOwn(encounter.participants, allyId) ||
    !actor || actor.kind !== "character" || !ally || ally.kind !== "character" || actorId === allyId
  ) throw new Error("Escolha outro combatente aliado no turno do líder.");
  if (
    context.alliedInteractionConfirmed !== true ||
    getSessionAwareness(session, actorId) === "unaware" ||
    getSessionAwareness(session, allyId) === "unaware"
  ) throw new Error("O líder precisa poder interagir com o aliado confirmado pelo mestre.");
  if (!context.actorAdvantages.some((entry) =>
    entry.advantageId === FORTUNE_ADVANTAGES.leadership && entry.ranks > 0,
  )) throw new Error("A ficha do combatente não possui Liderança.");

  const condition = ally.conditions.find((entry) => entry.id === conditionInstanceId);
  if (!condition || !isLeadershipConditionId(condition.conditionId)) {
    throw new Error("Escolha uma ocorrência de Tonto, Fatigado ou Atordoado do aliado.");
  }

  const nextEncounter = applyEncounterEvent(encounter, {
    type: "spend-action", participantId: actorId, actionType: "standard", actionNature: "mental",
  }, session).state;
  const paid = applySessionEvent(session, {
    type: "spend-hero-point", participantId: actorId, purpose: "leadership",
  }).state;
  const nextSession = applySessionEvent(paid, {
    type: "remove-condition", participantId: allyId, conditionInstanceId,
  }).state;
  return { encounter: nextEncounter, session: nextSession, removed: condition };
}
