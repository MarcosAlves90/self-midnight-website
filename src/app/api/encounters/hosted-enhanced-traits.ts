import { readOptionalGmTabletopSheet } from "@/lib/tabletop-gm-active-sheet";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { reconcileLoadedTraitSources } from "@/modules/encounter-session-state/application/reconcile-sustained-personal-effects";
import { reconcileSessionEnhancedTraits, setEnhancedTraitSources, type ActiveEnhancedTraitSource } from "@/modules/power-uses/domain/enhanced-trait-session";
import type { EncounterState } from "@/modules/encounter-state";
import type { SessionState } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export type ScopedGmTraits = {
  gmId: string;
  deferred: Map<string, readonly ActiveEnhancedTraitSource[]>;
};

/** After admission/version checks, reconcile before rolling. The transaction
 * reads the linked sheets, not client-supplied totals, and returns only the
 * normalized session. Routes persist it together with the normal outcome. */
export async function settleHostedEnhancedTraitSession(
  db: Firestore, transaction: Transaction, current: EncounterDocument, session: SessionState, scopedGm?: ScopedGmTraits,
) {
  return reconcileLoadedTraitSources(current.state, session, async (id) => {
    const actor = current.state.participants[id];
    if (!actor?.characterId) return null;
    const owner = getEncounterParticipantUserId(actor);
    if (!scopedGm && owner !== current.adminId && !current.participantUserIds.includes(owner)) return null;
    const sheet = scopedGm
      ? await readOptionalGmTabletopSheet(db, transaction, scopedGm.gmId, owner, actor.characterId)
      : await transaction.get(db.collection("users").doc(owner).collection("characters").doc(actor.characterId));
    const sources = session.participants[id]?.activeEnhancedTraits;
    if (scopedGm && !sheet && sources?.length) scopedGm.deferred.set(id, sources);
    return sheet?.exists ? mapFirestoreToCharacter(sheet.id, sheet.data() ?? {}) : null;
  });
}

/** Use only for storage, after the scoped command and all its projections.
 * Unavailable sources do not contribute to the action or its returned session.
 * Keep still-sustainable records for the next authorized verification. */
export function preserveDeferredHostedTraits(state: EncounterState, session: SessionState, scope?: ScopedGmTraits) {
  if (!scope?.deferred.size) return session;
  let persisted = session;
  for (const [id, sources] of scope.deferred) {
    if (Object.hasOwn(state.participants, id) && persisted.participants[id]?.kind === "character") {
      persisted = setEnhancedTraitSources(persisted, id, sources);
    }
  }
  return reconcileSessionEnhancedTraits(persisted, { currentRound: state.round,
    completedTurnRounds: state.completedTurnRoundByParticipant, suppressions: state.nullifySuppressions });
}
