import type { CheckKind, CheckTrait } from "@/modules/check-resolution";
import type { EncounterState } from "@/modules/encounter-state";
import { projectEncounterGrabConditions } from "@/modules/encounter-state/domain/grab-maneuver";
import { collectSessionConditionModifiers } from "@/modules/session-state/domain/session-condition-modifiers";
import type { SessionState } from "@/modules/session-state";

/** Projection only: do not store this virtual token or send it to a resolver
 * that can write the supplied session. Shared condition sources remain intact. */
export function withGrabCheckConditions(
  encounter: EncounterState,
  session: SessionState,
  actorId: string,
  kind: CheckKind = "ataque",
  trait?: CheckTrait,
): SessionState {
  const actor = session.participants[actorId];
  if (
    !actor ||
    !projectEncounterGrabConditions(encounter, actorId).has("bound")
  )
    return session;
  if (
    collectSessionConditionModifiers(actor.conditions, kind, trait).length > 0
  )
    return session;
  return {
    ...session,
    participants: {
      ...session.participants,
      [actorId]: {
        ...actor,
        conditions: [
          ...actor.conditions,
          {
            id: "virtual:grab-bound:" + actorId,
            participantId: actorId,
            conditionId: "impaired",
            label: "Amarrado",
            components: ["penalty"],
            source: "grab-bound-projection",
          },
        ],
      },
    },
  };
}
