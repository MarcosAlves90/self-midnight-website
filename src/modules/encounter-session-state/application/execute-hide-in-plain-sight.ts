import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import { resolveOpposedCheck, type D20Roller } from "@/modules/check-resolution";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { getSessionAwareness, getSessionCheckRestriction, getSessionMovementRestriction, type SessionState } from "@/modules/session-state";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";
import { getCombatMovementFeet, listChargeMovementModes, type ChargeMovementMode } from "./prepare-ground-charge";

export interface HideInPlainSightCommand {
  type: "hide-in-plain-sight"; expectedVersion: number; participantId: string; observerId: string;
  cover: "cover" | "concealment"; distanceFeet: number; movement: ChargeMovementMode;
}
export interface HideInPlainSightReceipt {
  participantId: string; observerId: string;
  outcome: "hidden" | "detected";
  stealthTotal: number; perceptionTotal: number;
}

/** Deluxe pp. 126–127, 136. This check doesn't move anyone or set universal concealment. */
export function executeHideInPlainSight(
  encounter: EncounterState, session: SessionState, command: HideInPlainSightCommand,
  hider: CharacterDocument, observer: CharacterDocument, roll: D20Roller,
): EncounterState {
  assertEncounterMutationAllowed(encounter);
  const { participantId, observerId, distanceFeet, movement } = command;
  if (participantId === observerId || !Number.isFinite(distanceFeet) || distanceFeet < 0 ||
      !["ground", "flight"].includes(movement) || (command.cover !== "cover" && command.cover !== "concealment"))
    throw new Error("Selecione cobertura ou ocultação válida e um observador.");
  const matches = (id: string, sheet: CharacterDocument) => {
    const actor = Object.hasOwn(encounter.participants, id) ? encounter.participants[id] : undefined;
    return actor && actor.kind !== "object" && Object.hasOwn(session.participants, id) &&
      session.participants[id].kind !== "object" && actor.characterId === sheet.id &&
      getEncounterParticipantUserId(actor) === sheet.userId;
  };
  if (!matches(participantId, hider) || !matches(observerId, observer))
    throw new Error("Ocultar-se exige fichas vinculadas.");
  if (!hasPositiveAdvantage(hider.advantages, "ocultar_se_a_plena_vista"))
    throw new Error("A ficha não possui a vantagem Ocultar-se à Plena Vista.");
  if (getSessionAwareness(session, participantId) === "unaware" || getSessionAwareness(session, observerId) === "unaware" ||
      getSessionCheckRestriction(session, participantId, "AGI") === "automatic-failure" ||
      getSessionCheckRestriction(session, observerId, "PRO") === "automatic-failure")
    throw new Error("O personagem ou o observador não está apto para este teste.");
  assertSessionActionAllowed(session, participantId, distanceFeet > 0 ? "move" : "free", "physical");
  const restriction = getSessionMovementRestriction(session, participantId);
  const speed = listChargeMovementModes(hider, {
    session, participantId, suppressions: encounter.nullifySuppressions,
  }).find((entry) => entry.mode === movement);
  if (!speed || (restriction === "immobile" && distanceFeet > 0) ||
      distanceFeet > getCombatMovementFeet(speed.rank, restriction === "hindered" ? 1 : 0))
    throw new Error("A cobertura não está ao alcance do movimento normal disponível.");
  const modifiers = (id: "FURTIVIDADE" | "PERCEPCAO", character: CharacterDocument, target: string) => {
    const skill = character.skills.find((entry) => entry.id === id) ?? INITIAL_SKILLS.find((entry) => entry.id === id);
    if (!skill) throw new Error("Perícia indisponível.");
    return getCharacterSkillCheckModifiers({ skill, attributes: character.attributes, session, participantId: target,
      ...(id === "PERCEPCAO" ? { checkTrait: "perception" as const } : {}) });
  };
  const result = resolveOpposedCheck({
    first: { label: "Esconder-se", kind: "pericia", modifiers: modifiers("FURTIVIDADE", hider, participantId) },
    second: { label: "Observar", kind: "pericia", checkTrait: "perception",
      modifiers: modifiers("PERCEPCAO", observer, observerId) },
  }, roll);
  return {
    ...encounter,
    lastHideInPlainSight: {
      participantId, observerId, outcome: result.winner === "first" ? "hidden" : "detected",
      stealthTotal: result.first.total, perceptionTotal: result.second.total,
    },
  };
}
