import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import { executeAid, type AidBenefit } from "@/modules/combat-actions/domain/execute-aid";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { canReachForAid } from "@/modules/encounter-state/domain/aid-eligibility";
import { assertSessionAttackAllowed, collectSessionAttackModifiers, type SessionState } from "@/modules/session-state";
import { unarmedSkill } from "./execute-unarmed-disarm";
import { withGrabCheckConditions } from "./grab-check-conditions";

export interface EncounterAidRequest {
  participantId: string;
  allyId: string;
  targetId: string;
  benefit: AidBenefit;
}

/** Handbook p. 246. The GM identifies ally and opponent; the server checks the
 * linked sheet, actual close attack position, and the ally's melee position. */
export function executeEncounterAid(
  encounter: EncounterState, session: SessionState, request: EncounterAidRequest,
  supporter: CharacterDocument, rollD20: D20Roller,
) {
  const { participantId, allyId, targetId, benefit } = request;
  if (encounter.activeParticipantId !== participantId || !encounter.started ||
      (benefit !== "attack" && benefit !== "defense") ||
      !canReachForAid(encounter, participantId, targetId) ||
      !canReachForAid(encounter, allyId, targetId)) {
    throw new Error("Auxílio precisa acontecer no turno ativo, com um aliado em combate corpo a corpo e um oponente ao alcance.");
  }
  const actor = encounter.participants[participantId];
  if (actor.characterId !== supporter.id || getEncounterParticipantUserId(actor) !== supporter.userId ||
      ![participantId, allyId, targetId].every((id) =>
        Object.hasOwn(session.participants, id) && session.participants[id].kind === "character")) {
    throw new Error("Auxílio exige personagens válidos e a ficha do personagem ativo.");
  }
  const fighting = supporter.attributes.find(({ id }) => id === "LUT")?.value;
  if (typeof fighting !== "number" || !Number.isSafeInteger(fighting))
    throw new Error("Auxílio exige uma graduação de Luta válida.");
  assertSessionAttackAllowed(session, participantId, "close", "physical");
  const checkSession = withGrabCheckConditions(encounter, session, participantId, "ataque", "fighting");
  const result = executeAid(encounter, session, {
    actionType: "standard",
    actionNature: "physical",
    benefit,
    aid: {
      supporterId: participantId, allyId, targetId, checkTrait: "fighting", advantages: supporter.advantages,
      modifiers: [
        { label: "Luta", value: fighting },
        { label: "Combate corpo a corpo desarmado", value: unarmedSkill(supporter, session, participantId) },
        ...collectSessionAttackModifiers(checkSession, {
          attackerId: participantId, targetId, range: "close", adjacent: true, checkTrait: "fighting",
        }),
      ],
    },
  }, rollD20);
  return {
    session: result.session,
    encounter: {
      ...result.encounter,
      lastAid: {
        actorId: participantId, allyId, targetId, round: encounter.round, benefit,
        bonus: result.resolution.bonus, checkTotal: result.resolution.check.total,
      },
    },
  };
}
