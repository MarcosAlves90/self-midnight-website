import { isDeepStrictEqual } from "node:util";
import type { DocumentReference, Transaction } from "firebase-admin/firestore";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { describeChanges, type AuditDocument, type AuditValue } from "@/modules/tabletop-audit/changes";

// Initial ceilings, to be measured with the assembled backend and emulator.
export const TABLETOP_AUDIT_RETENTION = 128;
export const TABLETOP_AUDIT_PATCH_LIMIT = 24 * 1024;
export const TABLETOP_AUDIT_COLLECTION = "tabletopAudit";
const controlId = "control";
const entryId = (sequence: number) => "entry-" + sequence;

type Actor = { id: string; role: "gm" | "player" };
type Movement = { type: "set-position" | "set-vehicle-position"; participantId: string };
type AuditHead = { sequence: number; lineage: number };
type Entry = {
  kind: string;
  tableId: string;
  actor: Actor;
  subjectIds: string[];
  round: number;
  activeParticipantId: string | null;
  expectedTableVersion: number;
  committedTableVersion: number;
  occurredAt: Date;
  reversible: boolean;
  barrier: boolean;
  patch?: string;
};

/** Do not coerce non-JSON values (timestamps, transforms, etc.) into replayable data. */
function canonicalize(value: unknown, depth = 0): AuditValue {
  if (depth > 26) throw new Error("Audit projection exceeds structural limit");
  if (value === null || typeof value === "string" || typeof value === "boolean" ||
      (typeof value === "number" && Number.isFinite(value))) return value;
  if (Array.isArray(value)) return value.map((item) => canonicalize(item, depth + 1));
  if (typeof value !== "object" || value === null ||
      (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null))
    throw new Error("Unsupported audit projection");
  return Object.fromEntries(Object.entries(value).flatMap(([key, item]) =>
    item === undefined ? [] : [[key, canonicalize(item, depth + 1)]]));
}

function auditEnabled() {
  return process.env.MIDNIGHT_TABLETOP_AUDIT_ENABLED === "true";
}

function parseHead(data: FirebaseFirestore.DocumentData | undefined): AuditHead {
  if (!data) return { sequence: 0, lineage: 0 };
  if (!Number.isSafeInteger(data.sequence) || data.sequence < 1 ||
      !Number.isSafeInteger(data.lineage) || data.lineage < 0) throw new Error("Invalid tabletop audit head");
  return { sequence: data.sequence, lineage: data.lineage };
}

async function prepareAppend(tx: Transaction, table: DocumentReference, entry: Entry) {
  const journal = table.collection(TABLETOP_AUDIT_COLLECTION);
  const control = journal.doc(controlId);
  const head = parseHead((await tx.get(control)).data());
  const sequence = head.sequence + 1;
  if (!Number.isSafeInteger(sequence)) throw new Error("Tabletop audit sequence exhausted");
  const id = entryId(sequence);
  // Firestore requires all reads before writes. Call this closure only after
  // other readers finish, in the same transaction that commits the action.
  return () => {
    tx.create(journal.doc(id), { ...entry, id, sequence, lineage: head.lineage });
    tx.set(control, { sequence, lineage: head.lineage });
    if (sequence > TABLETOP_AUDIT_RETENTION) tx.delete(journal.doc(entryId(sequence - TABLETOP_AUDIT_RETENTION)));
  };
}

export async function prepareTabletopMovementAudit(
  tx: Transaction, table: DocumentReference, before: EncounterDocument, after: EncounterDocument,
  actor: Actor, command: Movement,
) {
  if (!auditEnabled() || before.tabletop !== true || before.status !== "active") return undefined;
  const old = { state: before.state, session: before.session };
  const next = { state: after.state, session: after.session };
  if (isDeepStrictEqual(old, next)) return undefined;

  let patch: string | undefined;
  try {
    const changes = describeChanges(canonicalize(old) as AuditDocument, canonicalize(next) as AuditDocument);
    if (!changes.length) return undefined;
    // Do not persist other personal, authority, or transient state as a side effect of a move.
    // Until its side effects are explicitly modeled, record that command as a reversal barrier.
    const positionKey = command.type === "set-position" ? "position" : "vehiclePosition";
    if (changes.every(({ path }) =>
      path[0] === "state" && path[1] === "participants" && path[2] === command.participantId && path[3] === positionKey)) {
      const serialized = JSON.stringify(changes);
      if (Buffer.byteLength(serialized) <= TABLETOP_AUDIT_PATCH_LIMIT) patch = serialized;
    }
  } catch {
    // Unsupported projections are recorded as an opaque barrier, never as a lossy replay.
  }

  return prepareAppend(tx, table, {
    kind: command.type, tableId: table.id, actor, subjectIds: [command.participantId],
    round: before.state.round, activeParticipantId: before.state.activeParticipantId ?? null,
    expectedTableVersion: before.version, committedTableVersion: after.version, occurredAt: after.updatedAt,
    reversible: patch !== undefined, barrier: patch === undefined,
    ...(patch === undefined ? {} : { patch }),
  });
}

export async function prepareTabletopAuditRemoval(tx: Transaction, table: DocumentReference) {
  const journal = table.collection(TABLETOP_AUDIT_COLLECTION);
  const control = journal.doc(controlId);
  // Check even if recording is now disabled, so old retained entries still get removed.
  const head = parseHead((await tx.get(control)).data());
  if (head.sequence === 0) return undefined;
  const first = Math.max(1, head.sequence - TABLETOP_AUDIT_RETENTION + 1);
  return () => {
    for (let sequence = first; sequence <= head.sequence; sequence++) {
      tx.delete(journal.doc(entryId(sequence)));
    }
    tx.delete(control);
  };
}
