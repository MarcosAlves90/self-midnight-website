import type { Skill } from "@/lib/types/character";
import type { AdvantageInstance } from "@/modules/advantages";
import {
  FORTUNE_ADVANTAGES,
  getBeginnersLuckTemporaryRanks,
} from "@/modules/advantages/domain/fortune-advantage-profile";
import { applyEncounterEvent, type EncounterState } from "@/modules/encounter-state";
import { applySessionEvent, getSessionAwareness, type SessionState } from "@/modules/session-state";
import { getBeginnersLuckSceneRanks } from "@/modules/session-state/domain/fortune-scene";

export function executeBeginnersLuck(
  session: SessionState,
  participantId: string,
  skillId: string,
  skills: readonly Skill[],
  advantages: readonly AdvantageInstance[],
): SessionState {
  if (!Object.hasOwn(session.participants, participantId) || session.participants[participantId].kind !== "character") {
    throw new Error("Sorte de Principiante exige um combatente.");
  }
  const skill = skills.find((item) => item.id === skillId && item.isTemplate !== true);
  if (!skill || getBeginnersLuckTemporaryRanks(skill.value ?? 0) === 0) {
    throw new Error("Selecione uma perícia concreta com até quatro graduações.");
  }
  if (!advantages.some((entry) => entry.advantageId === FORTUNE_ADVANTAGES.beginnersLuck && entry.ranks > 0)) {
    throw new Error("A ficha não possui Sorte de Principiante.");
  }
  if (getBeginnersLuckSceneRanks(session, participantId, skillId) > 0) {
    throw new Error("Esta perícia já recebeu o benefício nesta cena.");
  }
  const paid = applySessionEvent(session, {
    type: "spend-hero-point", participantId, purpose: "beginners-luck",
  }).state;
  return { ...paid, fortuneScene: {
    ...paid.fortuneScene,
    beginnersLuck: [...(paid.fortuneScene?.beginnersLuck ?? []), { participantId, skillId }],
  } };
}

/** confirmedAllyIds must come from a positive GM adjudication of alliance and interaction. */
export function executeInspire(
  encounter: EncounterState,
  session: SessionState,
  actorId: string,
  confirmedAllyIds: readonly string[],
  advantages: readonly AdvantageInstance[],
) {
  if (!encounter.started || encounter.activeParticipantId !== actorId ||
    session.participants[actorId]?.kind !== "character" ||
    getSessionAwareness(session, actorId) === "unaware") {
    throw new Error("Inspiração exige o turno de um combatente consciente.");
  }
  if (!Array.isArray(confirmedAllyIds) || confirmedAllyIds.length === 0 ||
    new Set(confirmedAllyIds).size !== confirmedAllyIds.length ||
    confirmedAllyIds.some((id) => id === actorId ||
      !Object.hasOwn(encounter.participants, id) || session.participants[id]?.kind !== "character" ||
      getSessionAwareness(session, id) === "unaware",
    )) throw new Error("Selecione aliados distintos que possam interagir.");
  if (session.fortuneScene?.inspirations?.some((entry) => entry.actorId === actorId)) {
    throw new Error("Inspiração já foi usada nesta cena.");
  }
  const rank = Math.min(5, advantages.filter((entry) =>
    entry.advantageId === FORTUNE_ADVANTAGES.inspire && Number.isSafeInteger(entry.ranks) && entry.ranks > 0,
  ).reduce((sum, entry) => sum + entry.ranks, 0));
  if (rank <= 0) throw new Error("A ficha não possui Inspiração.");
  const nextEncounter = applyEncounterEvent(encounter, {
    type: "spend-action", participantId: actorId, actionType: "standard", actionNature: "mental",
  }, session).state;
  const paid = applySessionEvent(session, {
    type: "spend-hero-point", participantId: actorId, purpose: "inspiration",
  }).state;
  const nextSession: SessionState = { ...paid, fortuneScene: {
    ...paid.fortuneScene,
    inspirations: [...(paid.fortuneScene?.inspirations ?? []), { actorId, allyIds: [...confirmedAllyIds], rank, active: true }],
  } };
  return { encounter: nextEncounter, session: nextSession };
}
