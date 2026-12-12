import { isDeepStrictEqual } from "node:util";
import type { CollectionReference, DocumentReference, Transaction } from "firebase-admin/firestore";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { describeChanges, type AuditDocument, type AuditValue, type RecordedChange } from "@/modules/tabletop-audit/changes";

// Initial ceilings, to be measured with the assembled backend and emulator.
export const TABLETOP_AUDIT_RETENTION = 128;
export const TABLETOP_AUDIT_PATCH_LIMIT = 24 * 1024;
export const TABLETOP_AUDIT_COLLECTION = "tabletopAudit";
export const auditControlId = "control";
const entryId = (sequence: number) => "entry-" + sequence;

type Actor = { id: string; role: "gm" | "player" };
type Movement = { type: "set-position" | "set-vehicle-position"; participantId: string };
export type AuditHead = {
  sequence: number;
  lineage: number;
  tableVersion: number;
  fence: number;
  inactive: number[];
  redoStack: number[];
};
export type AuditEntry = {
  operation: "action" | "undo" | "redo";
  actionIds?: string[];
  undoId?: string;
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

export function tabletopAuditEnabled() {
  return process.env.MIDNIGHT_TABLETOP_AUDIT_ENABLED === "true";
}

export function parseAuditHead(data: FirebaseFirestore.DocumentData | undefined): AuditHead {
  if (!data) return { sequence: 0, lineage: 0, tableVersion: 0, fence: 0, inactive: [], redoStack: [] };
  if (!Number.isSafeInteger(data.sequence) || data.sequence < 1 ||
      !Number.isSafeInteger(data.lineage) || data.lineage < 0) throw new Error("Invalid tabletop audit head");
  // Old prerelease rows can be retained, but never reversed across an unknown version gap.
  const tableVersion = data.tableVersion ?? 0;
  const fence = data.fence ?? (tableVersion === 0 ? data.sequence : 0);
  const parseList = (items: unknown) => {
    if (!Array.isArray(items) || items.length > TABLETOP_AUDIT_RETENTION ||
        items.some((sequence) => !Number.isSafeInteger(sequence) || sequence <= fence || sequence > data.sequence))
      throw new Error("Invalid tabletop audit index");
    return items as number[];
  };
  if (!Number.isSafeInteger(tableVersion) || tableVersion < 0 ||
      !Number.isSafeInteger(fence) || fence < 0 || fence > data.sequence) throw new Error("Invalid tabletop audit fence");
  return { sequence: data.sequence, lineage: data.lineage, tableVersion, fence,
    inactive: parseList(data.inactive ?? []), redoStack: parseList(data.redoStack ?? []) };
}

export function stageAuditAppend(
  tx: Transaction, journal: CollectionReference, head: AuditHead, entry: AuditEntry,
  index: Omit<AuditHead, "sequence" | "tableVersion">,
) {
  const sequence = head.sequence + 1;
  if (!Number.isSafeInteger(sequence)) throw new Error("Tabletop audit sequence exhausted");
  const id = entryId(sequence);
  const keep = (prior: number) => prior > Math.max(index.fence, sequence - TABLETOP_AUDIT_RETENTION);
  // Firestore requires all reads before writes. Call this closure only after
  // other readers finish, in the same transaction that commits the action.
  return () => {
    tx.create(journal.doc(id), { ...entry, id, sequence, entrySequence: sequence, lineage: index.lineage });
    tx.set(journal.doc(auditControlId), { ...index, sequence, tableVersion: entry.committedTableVersion,
      inactive: index.inactive.filter(keep), redoStack: index.redoStack.filter(keep) });
    if (sequence > TABLETOP_AUDIT_RETENTION) tx.delete(journal.doc(entryId(sequence - TABLETOP_AUDIT_RETENTION)));
    return id;
  };
}

export function auditProjection(state: unknown, session: unknown) {
  return canonicalize({ state, session }) as AuditDocument;
}

export function isPositionChange({ path }: RecordedChange, participantId: string, positionKey?: string) {
  return (path.length === 4 ||
    (path.length === 5 && ["x", "y", "z", "elevation", "height"].includes(path[4]!))) &&
    path[0] === "state" && path[1] === "participants" && path[2] === participantId &&
    (positionKey ? path[3] === positionKey : (path[3] === "position" || path[3] === "vehiclePosition"));
}

async function prepareAppend(tx: Transaction, table: DocumentReference, entry: AuditEntry) {
  const journal = table.collection(TABLETOP_AUDIT_COLLECTION);
  const head = parseAuditHead((await tx.get(journal.doc(auditControlId))).data());
  const gap = head.sequence > 0 && head.tableVersion !== entry.expectedTableVersion;
  return stageAuditAppend(tx, journal, head, entry, {
    fence: gap ? head.sequence : head.fence,
    lineage: head.lineage + Number(gap || head.redoStack.length > 0),
    inactive: gap ? [] : head.inactive,
    redoStack: [],
  });
}

async function prepareNoop(tx: Transaction, table: DocumentReference, expected: number, committed: number) {
  const control = table.collection(TABLETOP_AUDIT_COLLECTION).doc(auditControlId);
  const head = parseAuditHead((await tx.get(control)).data());
  // A no-op may increment the encounter version; advance the exact known
  // fence only, never bridge a gap from an unrecorded write.
  if (head.sequence === 0 || head.tableVersion !== expected) return undefined;
  return () => tx.update(control, { tableVersion: committed });
}

export async function prepareTabletopMovementAudit(
  tx: Transaction, table: DocumentReference, before: EncounterDocument, after: EncounterDocument,
  actor: Actor, command: Movement,
) {
  if (!tabletopAuditEnabled() || before.tabletop !== true || before.status !== "active") return undefined;
  const old = { state: before.state, session: before.session };
  const next = { state: after.state, session: after.session };
  if (isDeepStrictEqual(old, next)) return prepareNoop(tx, table, before.version, after.version);

  let patch: string | undefined;
  try {
    const changes = describeChanges(auditProjection(old.state, old.session), auditProjection(next.state, next.session));
    if (!changes.length) return prepareNoop(tx, table, before.version, after.version);
    // Do not persist other personal, authority, or transient state as a side effect of a move.
    // Until its side effects are explicitly modeled, record that command as a reversal barrier.
    const positionKey = command.type === "set-position" ? "position" : "vehiclePosition";
    if (positionKey === "position" && changes.every((change) => isPositionChange(change, command.participantId, positionKey))) {
      const serialized = JSON.stringify(changes);
      if (Buffer.byteLength(serialized) <= TABLETOP_AUDIT_PATCH_LIMIT) patch = serialized;
    }
  } catch {
    // Unsupported projections are recorded as an opaque barrier, never as a lossy replay.
  }

  return prepareAppend(tx, table, {
    operation: "action", kind: command.type, tableId: table.id, actor, subjectIds: [command.participantId],
    round: before.state.round, activeParticipantId: before.state.activeParticipantId ?? null,
    expectedTableVersion: before.version, committedTableVersion: after.version, occurredAt: after.updatedAt,
    reversible: patch !== undefined, barrier: patch === undefined,
    ...(patch === undefined ? {} : { patch }),
  });
}

export async function prepareTabletopAuditRemoval(tx: Transaction, table: DocumentReference) {
  const journal = table.collection(TABLETOP_AUDIT_COLLECTION);
  const control = journal.doc(auditControlId);
  // Check even if recording is now disabled, so old retained entries still get removed.
  const head = parseAuditHead((await tx.get(control)).data());
  if (head.sequence === 0) return undefined;
  const first = Math.max(1, head.sequence - TABLETOP_AUDIT_RETENTION + 1);
  return () => {
    for (let sequence = first; sequence <= head.sequence; sequence++) {
      tx.delete(journal.doc(entryId(sequence)));
    }
    tx.delete(control);
  };
}
