import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import { rollCheck, type D20Roller } from "@/modules/check-resolution";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import {
  applySessionEvent, collectSessionConditionModifiers, getSessionAbilityRankProjection,
  getSessionAwareness, getSessionCheckRestriction, type SessionState,
} from "@/modules/session-state";
import { getInspirationModifier } from "@/modules/session-state/domain/fortune-scene";
import { getMeditativeTrance, MEDITATIVE_TRANCE_ID, MEDITATIVE_TRANCE_SOURCE } from "@/modules/session-state/domain/meditative-trance";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import { resolveCharacterSkillCheckOutcome } from "@/modules/skill-resolution";

type Identity = { type: "meditative-trance"; participantId: string; expectedVersion: number };
export type MeditativeTranceCommand = Identity & (
  | { operation: "enter"; uninterruptedSeconds: number }
  | { operation: "leave" }
  | { operation: "assess"; observerId: string }
);

export interface TranceReceipt {
  participantId: string;
  outcome: "entered" | "failed" | "left" | "detected" | "not-detected";
  observerId?: string;
  total?: number;
  difficulty?: number;
}

export function getTranceAbilityRank(
  sheet: CharacterDocument, session: SessionState, participantId: string, id: "PRO" | "VIG",
) {
  const projected = getSessionAbilityRankProjection(session, participantId, id);
  const rank = projected.status === "known" ? projected.effectiveRank
    : sheet.attributes.find((attribute) => attribute.id === id)?.value;
  if (typeof rank !== "number" || !Number.isSafeInteger(rank)) throw new Error("Graduação de habilidade indisponível.");
  return rank;
}

/** Deluxe p. 140. The GM confirms scene time, not an invented real-time countdown. */
export function executeMeditativeTrance(
  encounter: EncounterState,
  session: SessionState,
  command: MeditativeTranceCommand,
  sheet: CharacterDocument,
  observerSheet: CharacterDocument | undefined,
  roll: D20Roller,
): { encounter: EncounterState; session: SessionState } {
  assertEncounterMutationAllowed(encounter);
  const { participantId, operation } = command;
  const matches = (id: string, character: CharacterDocument | undefined) => {
    const participant = Object.hasOwn(encounter.participants, id) ? encounter.participants[id] : undefined;
    return character && participant && participant.kind !== "object" &&
      Object.hasOwn(session.participants, id) && session.participants[id].kind !== "object" &&
      participant.characterId === character.id && getEncounterParticipantUserId(participant) === character.userId;
  };
  if (!matches(participantId, sheet)) throw new Error("Transe exige uma ficha vinculada.");
  const current = getMeditativeTrance(session, participantId);
  const withReceipt = (session: SessionState, receipt: TranceReceipt) => ({
    encounter: { ...encounter, lastMeditativeTrance: receipt }, session,
  });
  if (operation === "leave") {
    if (!current) throw new Error("O personagem não está em transe.");
    if (getSessionAwareness(session, participantId) === "unaware" ||
        session.participants[participantId].conditions.some(({ conditionId }) => ["morto", "dead"].includes(conditionId)))
      throw new Error("O personagem não está consciente para encerrar o transe voluntariamente.");
    return withReceipt(applySessionEvent(session, {
      type: "remove-condition", participantId, conditionInstanceId: current.id,
    }).state, { participantId, outcome: "left" });
  }
  if (operation === "assess") {
    if (!current || current.tranceAwarenessDc === undefined || participantId === command.observerId ||
        !observerSheet || !matches(command.observerId, observerSheet))
      throw new Error("Selecione um observador vinculado e um personagem em transe.");
    const observerId = command.observerId;
    assertSessionActionAllowed(session, observerId, "free", "mental");
    if (getSessionAwareness(session, observerId) === "unaware") throw new Error("O observador não está consciente.");
    const perception = observerSheet.skills.find(({ id }) => id === "PERCEPCAO")
      ?? INITIAL_SKILLS.find(({ id }) => id === "PERCEPCAO");
    if (!perception) throw new Error("Percepção indisponível.");
    const resolution = resolveCharacterSkillCheckOutcome({
      skillId: perception.id, skills: [perception], attributes: observerSheet.attributes,
      advantages: observerSheet.advantages, session, participantId: observerId, checkTrait: "perception",
      target: { label: "Sinais vitais", kind: "cd", value: current.tranceAwarenessDc },
    }, roll);
    const check = resolution.kind === "resolved" ? resolution.result.skill.check : undefined;
    return withReceipt(session, {
      participantId, observerId, difficulty: current.tranceAwarenessDc,
      outcome: check?.outcome === "success" ? "detected" : "not-detected",
      ...(check ? { total: check.total } : {}),
    });
  }
  if (operation !== "enter" || !Number.isSafeInteger(command.uninterruptedSeconds) ||
      command.uninterruptedSeconds < 60 || command.uninterruptedSeconds > 31_536_000)
    throw new Error("Confirme pelo menos um minuto ininterrupto de meditação.");
  if (current) throw new Error("O personagem já está em transe.");
  if (!hasPositiveAdvantage(sheet.advantages, "transe")) throw new Error("A ficha não possui a vantagem Transe.");
  assertSessionActionAllowed(session, participantId, "standard", "mental");
  if (getSessionAwareness(session, participantId) === "unaware" ||
      getSessionCheckRestriction(session, participantId, "PRO") === "automatic-failure")
    throw new Error("Prontidão indisponível para meditar.");
  const check = rollCheck({
    kind: "pericia",
    modifiers: [
      { label: "Prontidão", value: getTranceAbilityRank(sheet, session, participantId, "PRO") },
      ...collectSessionConditionModifiers(session.participants[participantId].conditions, "pericia"),
      ...getInspirationModifier(session, participantId),
    ],
    target: { label: "Meditar por um minuto", value: 15, kind: "cd" },
  }, roll);
  if (check.outcome === "failure") return withReceipt(session, {
    participantId, outcome: "failed", difficulty: 15, total: check.total,
  });
  return withReceipt(applySessionEvent(session, {
    type: "apply-condition", condition: {
      id: `trance:${participantId}`,
      conditionId: MEDITATIVE_TRANCE_ID, source: MEDITATIVE_TRANCE_SOURCE,
      participantId, label: "Transe meditativo", components: ["condition"],
      tranceAwarenessDc: check.total, duration: { kind: "permanent" },
    },
  }).state, { participantId, outcome: "entered", difficulty: 15, total: check.total });
}
