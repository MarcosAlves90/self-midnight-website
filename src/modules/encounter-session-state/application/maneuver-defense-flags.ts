import { getEncounterGrabDefense } from "@/modules/encounter-state/domain/grab-maneuver";
import { isVulnerableToFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import type { EncounterState } from "@/modules/encounter-state";

export function getEncounterManeuverDefenseFlags(
  encounter: EncounterState,
  actorId: string,
  targetId: string,
  canApplyFeint = true,
) {
  const grabDefense = getEncounterGrabDefense(encounter, targetId);
  return {
    opponentId: actorId,
    encounterDefenseless: grabDefense === "defenseless",
    encounterVulnerable:
      grabDefense === "vulnerable" ||
      encounter.participants[targetId]?.aimManeuver !== undefined ||
      isVulnerableToFeint(encounter, actorId, targetId, canApplyFeint),
  };
}
