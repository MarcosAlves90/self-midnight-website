import type { DocumentReference, Transaction } from "firebase-admin/firestore";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { prepareTabletopCommitAudit, tabletopAuditEnabled } from "./tabletop-audit-journal";

/** Called once per transaction attempt, after table access and before any writes.
 * Keep the transaction's own retry-stable dice provider; observe draws, don't generate any. */
export async function prepareCombatAudit(
  tx: Transaction, ref: DocumentReference, before: EncounterDocument, raw: FirebaseFirestore.DocumentData,
  user: { uid: string; isAdministrator: boolean },
  kind: string, request: Request, input: unknown, fail: (status: number, message: string) => Error,
  options?: { privateRecord?: true },
) {
  let audit: Awaited<ReturnType<typeof prepareTabletopCommitAudit>>;
  if (before.tabletop && tabletopAuditEnabled()) {
    const subjectIds = new Set<string>();
    if (before.state.activeParticipantId) subjectIds.add(before.state.activeParticipantId);
    const collect = (data: unknown, depth = 0) => {
      if (depth > 3 || !data || typeof data !== "object") return;
      if (Array.isArray(data)) {
        for (const entry of data) collect(entry, depth + 1);
        return;
      }
      for (const [key, value] of Object.entries(data)) {
        if (key.endsWith("Id") && typeof value === "string" &&
            Object.hasOwn(before.state.participants, value)) subjectIds.add(value);
        else if (key.endsWith("Ids") && Array.isArray(value)) {
          for (const id of value) if (typeof id === "string" && Object.hasOwn(before.state.participants, id)) subjectIds.add(id);
        }
        else collect(value, depth + 1);
      }
    };
    collect(input);
    audit = await prepareTabletopCommitAudit(tx, ref, { ...before }, raw,
      { id: user.uid, role: user.isAdministrator ? "gm" : "player" },
      { type: kind, subjectIds: [...subjectIds], ...(options?.privateRecord ? { privateRecord: true as const } : {}) }, request.headers.get("x-midnight-command-id"));
    if (audit?.invalidRequestId) throw fail(400, "Identificador de comando inválido.");
    if (audit?.duplicate) throw fail(409, "Este comando já foi registrado.");
  }
  const faces: number[] = [];
  let count = 0;
  let recorded = false;
  return {
    roll(draw: () => number) {
      if (!audit) return draw;
      return () => {
        const face = draw();
        count++;
        if (faces.length < 128) faces.push(face);
        return face;
      };
    },
    record(fields: FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>, secondary = false) {
      if (!audit) return;
      if (recorded) throw new Error("Combat audit must record only once per accepted command");
      recorded = true;
      audit.capture(fields);
      if (secondary) audit.markSecondaryWrite();
      audit.finish(undefined, count === 0 ? undefined : { faces, count });
    },
  };
}
