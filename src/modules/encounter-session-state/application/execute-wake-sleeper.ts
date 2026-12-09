import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import { getEncounterParticipantUserId, isValidEncounterPosition } from "@/modules/encounter-state";
import { isEncounterPerceptionBlocked } from "@/modules/encounter-state/domain/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { resolveCharacterSkillCheckOutcome } from "@/modules/skill-resolution";
import { buildPerceptionDifficulty, type SoundBarrier } from "@/modules/skill-resolution/domain/perception-context";
import { isAsleepCondition } from "@/modules/session-state/domain/sleep-condition";
import { isSessionSenseUnavailable } from "@/modules/session-state/domain/session-sense-availability";
import type { EncounterState } from "../../encounter-state";
import { wakeSessionParticipant, type SessionState } from "../../session-state";

export type WakeSleeperCommand = {
  type: "wake-sleeper";
  participantId: string;
  expectedVersion: number;
} & (
  | { reason: "hearing-perception"; hearingDegrees: number }
  | { reason: "sudden-movement" | "resistance-check" | "outside-hearing" }
);

function getWakingHearingContext(encounter: EncounterState, session: SessionState, id: string) {
  const row = Object.hasOwn(session.participants, id) ? session.participants[id] : undefined;
  if (!row?.conditions.some(({ conditionId }) => isAsleepCondition(conditionId)))
    throw new Error("O personagem não está adormecido.");
  const withoutSleep = { ...session, participants: { ...session.participants, [id]: {
    ...row, conditions: row.conditions.filter(({ conditionId }) => !isAsleepCondition(conditionId)),
  } } };
  if (isSessionSenseUnavailable(withoutSleep, id, "auditory") ||
      ["auditory", "normal-hearing", "hearing"].some((sense) => isEncounterPerceptionBlocked(encounter, id, sense)))
    throw new Error("O personagem não consegue ouvir o estímulo nesta cena.");
  return withoutSleep;
}

export type RollWakeHearingCommand = {
  type: "roll-wake-hearing";
  participantId: string;
  expectedVersion: number;
  sourceParticipantId: string;
  subtle: boolean;
  barrier: SoundBarrier;
};

export type WakeHearingReceipt = {
  participantId: string;
  sourceParticipantId: string;
  woke: boolean;
  difficulty: number;
  degrees?: number;
};

/** Deluxe Hero's Handbook pp. 19, 123–124. The map units are feet. */
export function rollWakeHearing(
  encounter: EncounterState,
  session: SessionState,
  command: RollWakeHearingCommand,
  sheet: CharacterDocument,
  roll: D20Roller,
) {
  assertEncounterMutationAllowed(encounter);
  const { participantId, sourceParticipantId, subtle, barrier } = command;
  const sleeper = Object.hasOwn(encounter.participants, participantId) ? encounter.participants[participantId] : undefined;
  const source = Object.hasOwn(encounter.participants, sourceParticipantId) ? encounter.participants[sourceParticipantId] : undefined;
  if (!sleeper || sleeper.kind === "object" || !sleeper.characterId || sleeper.characterId !== sheet.id ||
      getEncounterParticipantUserId(sleeper) !== sheet.userId)
    throw new Error("Escolha um personagem com ficha vinculada.");
  if (sourceParticipantId === participantId || !isValidEncounterPosition(source?.position) ||
      !isValidEncounterPosition(sleeper.position))
    throw new Error("Posicione o personagem e a origem do som no mapa.");
  const distanceFeet = Math.hypot(source.position.x - sleeper.position.x, source.position.y - sleeper.position.y);
  const checkSession = getWakingHearingContext(encounter, session, participantId);
  const { dc, modifiers } = buildPerceptionDifficulty("hearing", { subtle, barrier, distanceFeet, awakening: true });
  const perception = sheet.skills.find(({ id }) => id === "PERCEPCAO") ?? INITIAL_SKILLS.find(({ id }) => id === "PERCEPCAO");
  if (!perception) throw new Error("Percepção indisponível.");
  const outcome = resolveCharacterSkillCheckOutcome({
    skillId: perception.id, skills: [perception], attributes: sheet.attributes,
    advantages: sheet.advantages, session: checkSession, participantId, checkTrait: "perception",
    target: { label: "Acordar com o som", kind: "cd", value: dc }, modifiers,
  }, roll);
  const degrees = outcome.kind === "resolved" ? outcome.result.skill.check.degree : undefined;
  const woke = degrees !== undefined && degrees >= 3;
  const receipt: WakeHearingReceipt = { participantId, sourceParticipantId, woke, difficulty: dc,
    ...(degrees === undefined ? {} : { degrees }) };
  return {
    session: woke ? executeWakeSleeper(encounter, session, {
      type: "wake-sleeper", reason: "hearing-perception", participantId,
      expectedVersion: command.expectedVersion, hearingDegrees: degrees,
    }) : session,
    receipt,
  };
}

export function executeWakeSleeper(
  encounter: EncounterState,
  session: SessionState,
  event: WakeSleeperCommand,
): SessionState {
  const target = Object.hasOwn(encounter.participants, event.participantId)
    ? encounter.participants[event.participantId]
    : undefined;
  if (!target || target.kind === "object") {
    throw new Error("Escolha um personagem deste encontro.");
  }
  if (event.reason === "hearing-perception" || event.reason === "outside-hearing")
    getWakingHearingContext(encounter, session, event.participantId);
  const result = wakeSessionParticipant(session, {
    participantId: event.participantId,
    reason: event.reason === "outside-hearing" ? "hearing-perception" : event.reason,
    ...(event.reason === "hearing-perception"
      ? { hearingDegrees: event.hearingDegrees }
      : event.reason === "outside-hearing" ? { hearingDegrees: 3 } : {}),
  });
  if (!result.woke) throw new Error("O personagem não está adormecido.");
  return result.session;
}
