import type { EncounterDocument } from "@/services/repository/encounter-repo";

/** A pending fatigue preference belongs to one encounter participant,
 * independent of whose turn it is. This does not itself confer sheet access. */
export function hasPendingTabletopFatigueChoice(table: EncounterDocument, id: string): boolean {
  if (table.status !== "active" || !table.state.started || !Object.hasOwn(table.state.participants, id)) return false;
  const participant = table.state.participants[id];
  if (!participant?.characterId || participant.kind === "object") return false;
  const session = table.session?.participants[id];
  if (session?.kind !== "character") return false;
  const { extraEffort, heroPoints } = session;
  return extraEffort.useHeroPointForFatigue === true || (heroPoints > 0 && (
    extraEffort.pendingFatigue > 0 || (extraEffort.deferredResistance?.some((entry) => !entry.due) ?? false)
  ));
}
