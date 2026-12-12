import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { isHeroPointRecoverableConditionId } from "@/modules/hero-point-uses";

export function canOfferTabletopHeroRecovery(table: EncounterDocument, id: string, conditionId?: string) {
  if (!table.tabletop || table.status !== "active" || !table.state.started ||
      !Object.hasOwn(table.state.participants, id)) return false;
  const actor = table.state.participants[id], session = table.session?.participants[id];
  return !!actor?.characterId && actor.kind !== "object" && session?.kind === "character" &&
    session.heroPoints > 0 && session.conditions.some((entry) =>
      (conditionId === undefined || entry.id === conditionId) && isHeroPointRecoverableConditionId(entry.conditionId));
}
