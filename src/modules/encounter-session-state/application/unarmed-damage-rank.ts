import type { CharacterDocument } from "@/lib/types/character";
import { getEnhancedTraitRank } from "@/modules/power-uses/domain/enhanced-trait-session";
import { getSessionPersonalSizeProjection } from "@/modules/power-uses/domain/personal-size-session";
import { getSessionCheckRestriction, getWeakenedTraitPoints, type SessionState } from "@/modules/session-state";
import { getWeakenedAbilityRankLoss } from "@/modules/session-state/domain/weakened-ability-rank-loss";

export function getPurchasedUnarmedDamageRank(sheet: Pick<CharacterDocument, "attributes">, session: SessionState, participantId: string) {
  const base = sheet.attributes.find(({ id }) => id === "FOR")?.value ?? 0;
  const size = getSessionPersonalSizeProjection(session, participantId)?.strength ?? 0;
  const enhanced = getEnhancedTraitRank(session, participantId, "ability", "FOR");
  return base + size + enhanced;
}

export function getUnarmedSceneDamageRank(sheet: Pick<CharacterDocument, "attributes">, session: SessionState, participantId: string) {
  if (getSessionCheckRestriction(session, participantId, "FOR") === "automatic-failure") return 0;
  return getPurchasedUnarmedDamageRank(sheet, session, participantId) -
    getWeakenedAbilityRankLoss(getWeakenedTraitPoints(session, participantId, "FOR"));
}
