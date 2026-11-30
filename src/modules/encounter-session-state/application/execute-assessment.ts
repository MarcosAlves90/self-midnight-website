import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import {
  projectAssessmentReport,
  type AssessmentInput,
} from "@/modules/advantages/domain/assessment-report";
import type { D20Roller } from "@/modules/check-resolution";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  getSessionAwareness,
  type SessionState,
} from "@/modules/session-state";
import { resolveOpposedCharacterSkillCheckOutcome } from "@/modules/skill-resolution";
import { withGrabCheckConditions } from "./grab-check-conditions";

interface AssessmentContext {
  encounter: EncounterState;
  session: SessionState;
  actorId: string;
  targetId: string;
  actorSheet: CharacterDocument;
  targetSheet: CharacterDocument;
  gmId: string;
  callerId: string;
  /** Confirmed by the GM, never accepted from the character's owner. */
  accuratelyPerceived: boolean;
}

/** Server-side only. Keep the draft out of shared encounter state, logs and archives.
 * Only deliver the final projection to the actor's verified owner. */
interface AssessmentDraft {
  outcome: "success" | "failure";
  degree: number;
  ownerId: string;
}

export function executeAssessment(
  ctx: AssessmentContext,
  rollD20: D20Roller,
): { encounter: EncounterState; privateDraft: AssessmentDraft } {
  const { encounter, session, actorId, targetId, actorSheet, targetSheet } =
    ctx;
  if (!ctx.gmId || ctx.callerId !== ctx.gmId) {
    throw new Error("A rolagem secreta de Avaliação é restrita ao mestre.");
  }
  const matches = (id: string, sheet: CharacterDocument) => {
    const participant = Object.hasOwn(encounter.participants, id)
      ? encounter.participants[id]
      : undefined;
    return (
      participant &&
      participant.kind !== "object" &&
      participant.characterId === sheet.id &&
      getEncounterParticipantUserId(participant) === sheet.userId &&
      session.participants[id]?.kind === "character"
    );
  };
  if (
    !encounter.started ||
    actorId === targetId ||
    !matches(actorId, actorSheet) ||
    !matches(targetId, targetSheet) ||
    !hasPositiveAdvantage(actorSheet.advantages, "avaliacao")
  ) {
    throw new Error(
      "Avaliação requer a vantagem e dois personagens com fichas vinculadas.",
    );
  }
  if (
    ctx.accuratelyPerceived !== true ||
    getSessionAwareness(session, actorId) === "unaware"
  ) {
    throw new Error(
      "O mestre deve confirmar que o autor percebe o alvo com precisão.",
    );
  }
  // The generic free-action path enforces the turn and may drop Aim.
  // Neither the assessment roll nor its result reaches the encounter.
  const afterAction = applyEncounterEvent(
    encounter,
    {
      type: "spend-action",
      participantId: actorId,
      actionType: "free",
      actionNature: "mental",
    },
    session,
  ).state;
  const side = (id: string, skillId: string, sheet: CharacterDocument) => {
    const skill =
      sheet.skills.find((entry) => entry.id === skillId) ??
      INITIAL_SKILLS.find((entry) => entry.id === skillId);
    if (!skill) throw new Error("Perícia de Avaliação não encontrada.");
    return {
      actorId: id,
      label: skill.name,
      skill,
      attributes: sheet.attributes,
      session: withGrabCheckConditions(encounter, session, id, "pericia"),
    };
  };
  const resolution = resolveOpposedCharacterSkillCheckOutcome(
    {
      first: side(actorId, "INTUICAO", actorSheet),
      second: side(targetId, "ENGANACAO", targetSheet),
    },
    rollD20,
  );
  if (resolution.kind === "automatic-failure") {
    return {
      encounter: afterAction,
      privateDraft: {
        ownerId: actorSheet.userId,
        degree: 1,
        outcome: resolution.winner === "first" ? "success" : "failure",
      },
    };
  }
  const { first, second, winner } = resolution.result;
  const margin = first.check.total - second.check.total;
  return {
    encounter: afterAction,
    privateDraft: {
      ownerId: actorSheet.userId,
      outcome: winner === "first" ? "success" : "failure",
      // Deluxe p. 14: a failure by exactly 5 is one degree, not two.
      degree:
        winner === "first"
          ? Math.floor(margin / 5) + 1
          : Math.max(1, Math.ceil(-margin / 5)),
    },
  };
}

export function discloseAssessment(
  draft: AssessmentDraft,
  verifiedOwnerId: string,
  selection: Omit<AssessmentInput, "outcome" | "degree">,
) {
  if (!verifiedOwnerId || verifiedOwnerId !== draft.ownerId) {
    throw new Error(
      "A revelação de Avaliação é restrita ao dono da ficha avaliante.",
    );
  }
  return projectAssessmentReport({
    ...selection,
    outcome: draft.outcome,
    degree: draft.degree,
  });
}
