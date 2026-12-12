import type { DocumentReference, Transaction } from "firebase-admin/firestore";
import { mapStoredEncounter, EncounterRouteHttpError } from "./[encounterId]/encounter-route-support";
import { prepareTabletopCommitAudit, tabletopAuditEnabled } from "./tabletop-audit-journal";

type CanvasSubject = { id: string; kind: string };

export async function prepareCanvasAudit(
  tx: Transaction, table: DocumentReference, raw: FirebaseFirestore.DocumentData,
  actorId: string, type: string, subjects: readonly CanvasSubject[], request: Request,
) {
  if (!tabletopAuditEnabled()) return undefined;
  const audit = await prepareTabletopCommitAudit(tx, table, mapStoredEncounter(table.id, raw), raw, { id: actorId, role: "gm" },
    { type, subjectIds: subjects.filter(({ kind }) => kind === "participant" || kind === "remote-vehicle").map(({ id }) => id),
      objects: subjects.map(({ kind, id }) => ({ kind, id })) }, request.headers.get("x-midnight-command-id"));
  if (audit?.invalidRequestId) throw new EncounterRouteHttpError(400, "Identificador de comando inválido.");
  if (audit?.duplicate) throw new EncounterRouteHttpError(409, "Este comando já foi registrado.");
  return audit;
}
