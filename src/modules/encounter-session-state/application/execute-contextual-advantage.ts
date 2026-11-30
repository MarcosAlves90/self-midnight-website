import { executeConnectedFavor } from "./execute-connected-favor";
import { executeFascinate, getActiveFascinateTargets } from "./execute-fascinate";
import { executeHideInPlainSight } from "./execute-hide-in-plain-sight";
import type { CharacterDocument } from "@/lib/types/character";
import type { D20Roller } from "@/modules/check-resolution";
import type { EncounterState } from "@/modules/encounter-state";
import type { ContextualAdvantageCommand } from "@/modules/encounter-state/application/encounter-event-policy";
import type { SessionState } from "@/modules/session-state";
import { adjudicateBenefit } from "./adjudicate-benefit";
import { executeDaze } from "./execute-daze";
import { executeFavoredEnvironment } from "./execute-favored-environment";
import { executeMeditativeTrance } from "./execute-meditative-trance";
import { resolveSocialInteraction } from "./resolve-social-interaction";

export function getContextualAdvantageRelatedParticipants(
  event: ContextualAdvantageCommand, encounter: EncounterState, session: SessionState,
): readonly string[] {
  switch (event.type) {
    case "connected-favor": return [event.contactId];
    case "daze":
    case "social-interaction": return [event.targetId];
    case "hide-in-plain-sight": return [event.observerId];
    case "meditative-trance": return event.operation === "assess" ? [event.observerId] : [];
    case "fascinate": return event.operation === "start" ? event.targetIds : event.operation === "maintain"
      ? getActiveFascinateTargets(encounter, session, event.participantId) : [];
    default: return [];
  }
}

export function executeContextualAdvantage({ encounter, session, event, actor, related, gmId, roll }: {
  encounter: EncounterState;
  session: SessionState;
  event: ContextualAdvantageCommand;
  actor: CharacterDocument;
  related: ReadonlyMap<string, CharacterDocument>;
  gmId: string;
  roll: D20Roller;
}): { encounter: EncounterState; session: SessionState } {
  const other = related.values().next().value;
  switch (event.type) {
    case "daze":
      if (!other) break;
      return executeDaze(encounter, session, event, actor, other, roll);
    case "social-interaction":
      if (!other) break;
      return { encounter: resolveSocialInteraction(encounter, session, event, actor, other, roll), session };
    case "meditative-trance":
      return executeMeditativeTrance(encounter, session, event, actor, other, roll);
    case "connected-favor":
      if (!other) break;
      return executeConnectedFavor(encounter, session, event, actor, other, roll);
    case "fascinate":
      return executeFascinate(encounter, session, event, actor, related, roll);
    case "adjudicate-benefit":
      return { encounter: adjudicateBenefit(encounter, event, actor, gmId), session };
    case "hide-in-plain-sight":
      if (!other) break;
      return { encounter: executeHideInPlainSight(encounter, session, event, actor, other, roll), session };
    case "favored-environment":
      return { encounter, session: executeFavoredEnvironment(encounter, session, event, actor) };
  }
  throw new Error("Ficha vinculada não encontrada.");
}
