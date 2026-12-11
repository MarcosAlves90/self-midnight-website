import { readOptionalGmTabletopSheet } from "@/lib/tabletop-gm-active-sheet";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import type { EncounterState } from "@/modules/encounter-state";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import type { SessionState } from "@/modules/session-state";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import {
  settleEncounterImmortality,
  type ImmortalityTimelineChange,
} from "@/modules/encounter-session-state/application/settle-encounter-immortality";

export async function settleHostedImmortality(
  db: Firestore,
  transaction: Transaction,
  current: EncounterDocument,
  encounter: EncounterState,
  session: SessionState,
  change?: ImmortalityTimelineChange,
  scopedGmId?: string,
) {
  if (!current.session) return { encounter, session };
  return settleEncounterImmortality({
    before: current.state, after: encounter, previousSession: current.session, session, change,
    loadSheet: async (id) => {
      const participant = Object.hasOwn(encounter.participants, id) ? encounter.participants[id] : undefined;
      if (!participant?.characterId || participant.kind === "object") return null;
      const owner = getEncounterParticipantUserId(participant);
      if (!scopedGmId && owner !== current.adminId && !current.participantUserIds.includes(owner)) return null;
      const sheet = scopedGmId
        ? await readOptionalGmTabletopSheet(db, transaction, scopedGmId, owner, participant.characterId)
        : await transaction.get(db.collection("users").doc(owner).collection("characters").doc(participant.characterId));
      return sheet?.exists ? mapFirestoreToCharacter(sheet.id, sheet.data() ?? {}) : null;
    },
  });
}
