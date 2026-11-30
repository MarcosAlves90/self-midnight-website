import type { CheckModifier } from "@/modules/check-resolution";
import { applyEncounterEvent, type EncounterState } from "@/modules/encounter-state";
import { encounterExtraEffortTurnKey } from "@/modules/encounter-session-state/application/resolve-encounter-extra-action";
import {
  applySessionEvent, getSessionActionRestriction, hasSessionAbsentAbility, type SessionState,
} from "@/modules/session-state";
import type { AdvantageInstance } from "@/modules/advantages";

export type ExtraordinaryBenefit = "action" | "bonus";
export type ExtraordinaryPair = readonly [ExtraordinaryBenefit, ExtraordinaryBenefit];

export function executeExtraordinaryPair(
  encounter: EncounterState, session: SessionState, actorId: string,
  advantages: readonly AdvantageInstance[], benefits: ExtraordinaryPair,
) {
  if (!encounter.started || encounter.activeParticipantId !== actorId ||
    session.participants[actorId]?.kind !== "character" || hasSessionAbsentAbility(session, actorId, "VIG"))
    throw new Error("Esforço Extraordinário exige o próprio turno e Vigor.");
  if (!advantages.some((entry) => entry.advantageId === "esforco_extraordinario" && entry.ranks > 0))
    throw new Error("A ficha não possui Esforço Extraordinário.");
  if (!Array.isArray(benefits) || benefits.length !== 2 || benefits.some((entry) => entry !== "action" && entry !== "bonus"))
    throw new Error("Selecione dois benefícios disponíveis.");
  const restriction = getSessionActionRestriction(session, actorId);
  if (restriction === "stunned" || (restriction === "dazed" && benefits.includes("action")))
    throw new Error("O combatente não pode ganhar as ações escolhidas.");
  const turnKey = encounterExtraEffortTurnKey(encounter.round, actorId);
  let nextSession = applySessionEvent(session, {
    type: "use-extraordinary-effort", participantId: actorId, turnKey, benefits,
  }).state;
  let nextEncounter = encounter;
  for (const entry of benefits) {
    if (entry === "action") nextEncounter = applyEncounterEvent(nextEncounter, {
      type: "grant-action", participantId: actorId, actionType: "standard", source: "extra-effort",
    }).state;
  }
  const count = benefits.filter((entry) => entry === "bonus").length;
  if (count) nextSession = { ...nextSession, fortuneScene: {
    ...nextSession.fortuneScene,
    extraordinaryDamageBonus: [...(nextSession.fortuneScene?.extraordinaryDamageBonus ?? []), {
      actorId, round: encounter.round, count,
    }],
  } };
  return { encounter: nextEncounter, session: nextSession };
}

/** Reuse the +/-2, +/-5 circumstance ladder. Two bonuses climb two steps, never past +5. */
function nextCircumstance(value: number): number {
  if (value === -5) return -2;
  if (value === -2) return 0;
  if (value === 0) return 2;
  if (value === 2) return 5;
  return value;
}

export function consumeExtraordinaryDamageBonus(
  session: SessionState, encounter: EncounterState, actorId: string, circumstances: readonly CheckModifier[],
) {
  const scene = session.fortuneScene;
  const entries = scene?.extraordinaryDamageBonus;
  const current = entries?.find((entry) => entry.actorId === actorId && entry.round === encounter.round);
  if (!scene || !entries || !current || encounter.activeParticipantId !== actorId) return undefined;
  const values = circumstances.map(({ value }) => value);
  const from = ([-5, 2, -2] as const).find((value) => values.includes(value)) ?? 0;
  const to = current.count === 2 ? nextCircumstance(nextCircumstance(from)) : nextCircumstance(from);
  const nextSession: SessionState = { ...session, fortuneScene: {
    ...scene, extraordinaryDamageBonus: entries.filter((entry) => entry.actorId !== actorId),
  } };
  return { session: nextSession, modifier: { label: "Esforço Extraordinário", value: to - from } };
}
