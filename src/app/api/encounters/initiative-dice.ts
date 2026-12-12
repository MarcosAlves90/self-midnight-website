import type { DocumentReference } from "firebase-admin/firestore";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import type { ResolvedInitiativeDice } from "@/modules/encounter-state/domain/initiative";
import { isTabletopAccountDocumentId, readTabletopOwnedSheet } from "@/lib/tabletop-account-access";
import { TabletopError } from "@/services/repository/tabletop-roster";
import { prepareDiceReceipt, tabletopDiceAvailable, validD20Faces } from "./tabletop-dice-receipts";
import { readDiceTableAccess } from "./tabletop-dice-settings";
import { mapStoredEncounter } from "./[encounterId]/encounter-route-support";

export async function publishInitiativeDice(
  ref: DocumentReference, gm: { uid: string; isAdministrator: boolean },
  version: number, rolled: readonly ResolvedInitiativeDice[],
  sharingAtRoll: boolean,
) {
  if (!tabletopDiceAvailable() || !gm.isAdministrator) return;
  const db = ref.firestore;
  await db.runTransaction(async (tx) => {
    const { raw } = await readDiceTableAccess(db, tx, ref, gm);
    const table = mapStoredEncounter(ref.id, raw);
    if (version !== table.version || !table.state.started || Date.now() - table.updatedAt.getTime() > 4_000) return;
    const faces: number[] = [];
    const subjectIds: string[] = [];
    for (const { participantId, faces: actual } of rolled) {
      const participants = table.state.participants;
      const subject = Object.hasOwn(participants, participantId) ? participants[participantId] : undefined;
      // The existing shared snapshot already contains both the result and
      // its initiative profile. Accept only explicit engine draws, never
      // infer a face from initiative minus modifiers or include hidden sheets.
      if (!subject?.initiativeProfile || subject.initiativeCheckSkipped ||
          !validD20Faces(actual) || !table.state.initiativeOrder.includes(participantId)) continue;
      if (subject.kind !== "object") {
        const owner = getEncounterParticipantUserId(subject);
        if (!isTabletopAccountDocumentId(owner) || !isTabletopAccountDocumentId(subject.characterId) || subject.npcCampaignId) continue;
        try { await readTabletopOwnedSheet(db, tx, owner, subject.characterId, ""); }
        catch (error) { if (error instanceof TabletopError) continue; throw error; }
      }
      if (faces.length + actual.length > 128) continue;
      faces.push(...actual);
      subjectIds.push(participantId);
    }
    if (!faces.length) return;
    const stage = await prepareDiceReceipt(tx, ref, { rollerId: gm.uid, rollerRole: "gm", audience: "eligible-table" }, version - 1, version, sharingAtRoll);
    stage?.(version, faces, faces.length, subjectIds);
  });
}
