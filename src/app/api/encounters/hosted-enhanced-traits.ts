import { readEligibleGmTabletopSheet } from "@/lib/tabletop-gm-active-sheet";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { reconcileLoadedTraitSources } from "@/modules/encounter-session-state/application/reconcile-sustained-personal-effects";
import type { SessionState } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

/** After admission/version checks, reconcile before rolling. The transaction
 * reads the linked sheets, not client-supplied totals, and returns only the
 * normalized session. Routes persist it together with the normal outcome. */
export async function settleHostedEnhancedTraitSession(
  db: Firestore, transaction: Transaction, current: EncounterDocument, session: SessionState, scopedGmId?: string,
) {
  return reconcileLoadedTraitSources(current.state, session, async (id) => {
    const actor = current.state.participants[id];
    if (!actor?.characterId) return null;
    const owner = getEncounterParticipantUserId(actor);
    if (!scopedGmId && owner !== current.adminId && !current.participantUserIds.includes(owner)) return null;
    const sheet = scopedGmId
      ? await readEligibleGmTabletopSheet(db, transaction, scopedGmId, owner, actor.characterId)
      : await transaction.get(db.collection("users").doc(owner).collection("characters").doc(actor.characterId));
    return sheet.exists ? mapFirestoreToCharacter(sheet.id, sheet.data() ?? {}) : null;
  });
}
