import { createHash, randomUUID } from "node:crypto";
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
export type AuditHead = {
  sequence: number;
  lineage: number;
  tableVersion: number;
  fence: number;
  inactive: number[];
  redoStack: number[];
  receipts: Array<{ key: string; sequence: number }>;
};
export type AuditEntry = {
  operation: "action" | "undo" | "redo";
  actionIds?: string[];
  undoId?: string;
  roll?: { d20: number; outcome: "success" | "failure" };
  dice?: { faces: number[]; count: number };
  kind: string;
  tableId: string;
  actor: Actor;
  subjectIds: string[];
  objects?: ReadonlyArray<{ kind: string; id: string }>;
  privateRecord?: true;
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
  if (!data) return { sequence: 0, lineage: 0, tableVersion: 0, fence: 0, inactive: [], redoStack: [], receipts: [] };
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
  const receipts = data.receipts ?? [];
  if (!Array.isArray(receipts) || receipts.length > TABLETOP_AUDIT_RETENTION ||
      receipts.some((item) => !item || typeof item.key !== "string" || !/^[a-f0-9]{64}$/.test(item.key) ||
        !Number.isSafeInteger(item.sequence) || item.sequence < 1 || item.sequence > data.sequence))
    throw new Error("Invalid tabletop audit receipts");
  return { sequence: data.sequence, lineage: data.lineage, tableVersion, fence, receipts,
    inactive: parseList(data.inactive ?? []), redoStack: parseList(data.redoStack ?? []) };
}

export function stageAuditAppend(
  tx: Transaction, journal: CollectionReference, head: AuditHead, entry: AuditEntry,
  index: Omit<AuditHead, "sequence" | "tableVersion">,
) {
  const sequence = head.sequence + 1;
  if (!Number.isSafeInteger(sequence)) throw new Error("Tabletop audit sequence exhausted");
  const id = entryId(sequence);
  const publicId = randomUUID();
  const keep = (prior: number) => prior > Math.max(index.fence, sequence - TABLETOP_AUDIT_RETENTION);
  // Firestore requires all reads before writes. Call this closure only after
  // other readers finish, in the same transaction that commits the action.
  return () => {
    tx.create(journal.doc(id), { ...entry, id, publicId, sequence, entrySequence: sequence, lineage: index.lineage });
    tx.set(journal.doc(auditControlId), { ...index, sequence, tableVersion: entry.committedTableVersion,
      inactive: index.inactive.filter(keep), redoStack: index.redoStack.filter(keep),
      receipts: index.receipts.filter((item) => item.sequence > sequence - TABLETOP_AUDIT_RETENTION) });
    if (sequence > TABLETOP_AUDIT_RETENTION) tx.delete(journal.doc(entryId(sequence - TABLETOP_AUDIT_RETENTION)));
    return publicId;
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

export function isReplayableTabletopChange(kind: string, change: RecordedChange, participantId: string) {
  if (kind === "set-position") return isPositionChange(change, participantId, "position");
  const { path } = change;
  return kind === "set-position-lock" && path.length === 4 &&
    path[0] === "state" && path[1] === "participants" && path[2] === participantId &&
    (path[3] === "positionLocked" || path[3] === "vehiclePositionLocked");
}

export async function prepareTabletopCommitAudit(
  tx: Transaction, table: DocumentReference, before: EncounterDocument, raw: FirebaseFirestore.DocumentData,
  actor: Actor, command: { type: string; participantId?: string; subjectIds?: readonly string[];
    objects?: ReadonlyArray<{ kind: string; id: string }>; privateRecord?: true },
  requestId?: string | null,
) {
  if (!tabletopAuditEnabled() || before.tabletop !== true || before.status !== "active") return undefined;
  const journal = table.collection(TABLETOP_AUDIT_COLLECTION);
  const control = journal.doc(auditControlId);
  const head = parseAuditHead((await tx.get(control)).data());
  const validRequestId = requestId && /^[A-Za-z0-9_-]{16,96}$/.test(requestId);
  const requestKey = validRequestId
    ? createHash("sha256").update(JSON.stringify([actor.id, requestId])).digest("hex") : undefined;
  const duplicate = requestKey !== undefined && head.receipts.some(({ key }) => key === requestKey);
  const committed: FirebaseFirestore.DocumentData = {};
  let hasWrites = false;
  let secondaryWrite = false;
  const capture = (fields: FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>) => {
    Object.assign(committed, fields);
    hasWrites = true;
  };
  const finish = (roll?: AuditEntry["roll"], dice?: AuditEntry["dice"]) => {
    if (!hasWrites && !secondaryWrite && !roll && !dice) return;
    const version: unknown = committed.version ?? before.version;
    if (!Number.isSafeInteger(version) || (version as number) < before.version) throw new Error("Invalid committed audit version");
    const committedVersion = version as number;

    const old = { state: before.state, session: before.session };
    const nextState = Object.hasOwn(committed, "state") ? committed.state : raw.state;
    const nextSession = Object.hasOwn(committed, "session") ? committed.session : raw.session;
    const otherChanges = secondaryWrite || Object.entries(committed).some(([key, value]) =>
      !["version", "state", "session", "updatedAt"].includes(key) && !isDeepStrictEqual(raw[key], value));
    let material = otherChanges || !isDeepStrictEqual(old, { state: nextState, session: nextSession });
    let patch: string | undefined;
    if (material && !otherChanges) {
      try {
        const changes = describeChanges(auditProjection(old.state, old.session), auditProjection(nextState, nextSession));
        material = changes.length > 0;
        if (command.participantId && changes.length &&
            changes.every((change) => isReplayableTabletopChange(command.type, change, command.participantId!))) {
          const serialized = JSON.stringify(changes);
          if (Buffer.byteLength(serialized) <= TABLETOP_AUDIT_PATCH_LIMIT) patch = serialized;
        }
      } catch {
        // Keep an opaque barrier for store types whose replay is not defined.
      }
    }
    if (!material && !roll && !dice) {
      // Version-only writes must not destroy redo or bridge a gap.
      if (head.sequence > 0 && head.tableVersion === before.version && before.version !== committedVersion)
        tx.update(control, { tableVersion: committedVersion });
      return;
    }
    const subjects = new Set(command.subjectIds ?? []);
    if (command.participantId) subjects.add(command.participantId);
    // Effects on different placed characters need live visibility checks too.
    // Only include identifiers, never material from sheets or session objects.
    const compareSubjects = (old: unknown, next: unknown) => {
      if (!old || !next || typeof old !== "object" || typeof next !== "object") return;
      const left = old as Record<string, unknown>;
      const right = next as Record<string, unknown>;
      for (const id of new Set([...Object.keys(left), ...Object.keys(right)])) {
        if (!isDeepStrictEqual(left[id], right[id])) subjects.add(id);
      }
    };
    compareSubjects(before.state.participants, nextState?.participants);
    compareSubjects(before.session?.participants, nextSession?.participants);
    const gap = head.sequence > 0 && head.tableVersion !== before.version;
    stageAuditAppend(tx, journal, head, {
      operation: "action", kind: command.type, tableId: table.id, actor, subjectIds: [...subjects],
      ...(command.objects?.length ? { objects: command.objects } : {}),
      ...(command.privateRecord ? { privateRecord: true as const } : {}),
      round: before.state.round, activeParticipantId: before.state.activeParticipantId ?? null,
      expectedTableVersion: before.version, committedTableVersion: committedVersion,
      occurredAt: committed.updatedAt instanceof Date ? committed.updatedAt : new Date(),
      reversible: patch !== undefined, barrier: material && patch === undefined,
      ...(roll ? { roll } : {}), ...(dice ? { dice } : {}), ...(patch === undefined ? {} : { patch }),
    }, {
      fence: gap ? head.sequence : head.fence,
      lineage: head.lineage + Number(gap || (material && head.redoStack.length > 0)),
      inactive: gap ? [] : head.inactive,
      redoStack: gap || material ? [] : head.redoStack,
      receipts: requestKey ? [...head.receipts, { key: requestKey, sequence: head.sequence + 1 }] : head.receipts,
    })();
  };
  return { capture, finish, markSecondaryWrite: () => { secondaryWrite = true; }, duplicate, invalidRequestId: requestId != null && !validRequestId };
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

/** Called only alongside a transaction.create on a newly allocated tabletop ID. */
export function recordTabletopCreation(
  tx: Transaction, ref: DocumentReference, document: EncounterDocument, actorId: string, kind: "create-table" | "duplicate-table",
) {
  if (!tabletopAuditEnabled() || document.tabletop !== true || document.status !== "active") return;
  const head = parseAuditHead(undefined);
  stageAuditAppend(tx, ref.collection(TABLETOP_AUDIT_COLLECTION), head, {
    operation: "action", kind, tableId: ref.id, actor: { id: actorId, role: "gm" },
    subjectIds: [], round: document.state.round, activeParticipantId: null,
    expectedTableVersion: 0, committedTableVersion: document.version,
    occurredAt: document.createdAt, reversible: false, barrier: true,
  }, head)();
}
