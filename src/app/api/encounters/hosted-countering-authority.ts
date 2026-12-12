import { readGmTabletopParticipantSheet, readOptionalGmTabletopSheet } from "@/lib/tabletop-gm-active-sheet";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { allowsTableAccess } from "./private-table-access";

export function counteringDeclarationAuthority(
  table: FirebaseFirestore.DocumentReference,
  declarationId: string,
) {
  return table.collection("actionAuthority").doc(`countering-damage:${declarationId}`);
}

/** Only server routes call this, after authorizing the table and loading the real declaration. */
export async function readCounteringDeclarationAuthority(
  db: FirebaseFirestore.Firestore,
  tx: FirebaseFirestore.Transaction,
  reference: FirebaseFirestore.DocumentReference,
  tableData: FirebaseFirestore.DocumentData | undefined,
  current: EncounterDocument,
  declaration: { id: string; ownerId: string; incoming: { participantId: string }; subjectId: string },
) {
  const authority = counteringDeclarationAuthority(reference, declaration.id);
  const proof = (await tx.get(authority)).data();
  if (!proof) return { kind: "owner" as const, authority };
  const uid = proof.requestedBy;
  const fail = {
    kind: "revoked" as const,
    authority,
    requestedBy: typeof uid === "string" ? uid : undefined,
  };
  if (typeof uid !== "string" || proof.actorId !== declaration.incoming.participantId ||
      proof.ownerId !== declaration.ownerId ||
      !await allowsTableAccess(db, tx, tableData, { uid, isAdministrator: true })) return fail;
  const scope = await readGmTabletopParticipantSheet(db, tx, current, uid, declaration.incoming.participantId);
  if (!scope || scope.ownerId !== proof.ownerId || scope.sheet.id !== proof.sheetId) return fail;
  const subject = current.state.participants[declaration.subjectId];
  if (!subject?.characterId || !await readOptionalGmTabletopSheet(
    db, tx, uid, getEncounterParticipantUserId(subject), subject.characterId,
  )) return fail;
  return { kind: "delegated" as const, authority, requestedBy: uid, scope };
}
