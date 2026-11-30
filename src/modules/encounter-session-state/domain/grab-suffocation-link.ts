import type { EncounterState } from "@/modules/encounter-state";
import { changeEncounterGrabHold, findEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import { applySessionEvent, type SessionState } from "@/modules/session-state";

export const grabSuffocationSource = (exposureId: string) => `grab-suffocation:${exposureId}`;

/** Deluxe Hero's Handbook pp. 134 and 248. Both first-degree restraint and
 * second-degree binding are ongoing holds. Binding does not synthesize a roll. */
export function bindGrabSuffocation(
  encounter: EncounterState,
  holderId: string,
  targetId: string,
  exposureId: string,
): EncounterState {
  const hold = findEncounterGrabHold(encounter, holderId);
  if (!encounter.started || hold?.targetId !== targetId || hold.suffocationExposureId)
    throw new Error("É necessário um agarrão ativo deste alvo sem exposição já vinculada.");
  return changeEncounterGrabHold(encounter, holderId, { ...hold, suffocationExposureId: exposureId });
}

export function isGrabSuffocationLinked(
  encounter: EncounterState,
  holderId: string,
  targetId: string,
  exposureId: string,
): boolean {
  const hold = findEncounterGrabHold(encounter, holderId);
  return encounter.started && hold?.targetId === targetId && hold.suffocationExposureId === exposureId;
}

export function unbindGrabSuffocation(
  encounter: EncounterState,
  holderId: string,
  targetId: string,
  exposureId: string,
): EncounterState {
  const hold = findEncounterGrabHold(encounter, holderId);
  if (hold?.targetId !== targetId || hold.suffocationExposureId !== exposureId)
    return encounter;
  const { suffocationExposureId: _exposureId, ...remaining } = hold;
  return changeEncounterGrabHold(encounter, holderId, remaining);
}

/** Keep game consequences already applied; release only the ongoing
 * source of lack of air, never a different hold or environmental exposure. */
export function releaseUnlinkedGrabAirRestrictions(
  encounter: EncounterState,
  session: SessionState,
): SessionState {
  const activeByTarget = new Map<string, Set<string>>();
  for (const participantId of Object.keys(encounter.participants)) {
    const hold = findEncounterGrabHold(encounter, participantId);
    if (!hold?.suffocationExposureId || !encounter.started) continue;
    const previous = activeByTarget.get(hold.targetId) ?? new Set<string>();
    previous.add(grabSuffocationSource(hold.suffocationExposureId));
    activeByTarget.set(hold.targetId, previous);
  }
  let next = session;
  for (const [participantId, participant] of Object.entries(session.participants)) {
    for (const condition of participant.conditions) {
      if (condition.conditionId !== "sem-ar" || condition.source !== "environmental-hazard" ||
        !condition.effectSource?.startsWith("grab-suffocation:") ||
        activeByTarget.get(participantId)?.has(condition.effectSource)) continue;
      next = applySessionEvent(next, {
        type: "remove-condition", participantId, conditionInstanceId: condition.id,
      }).state;
    }
  }
  return next;
}
