import { isDeepStrictEqual } from "node:util";
import { NextResponse } from "next/server";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { assertEligibleTabletopAccount } from "@/lib/tabletop-account-access";
import { readOptionalGmTabletopSheet } from "@/lib/tabletop-gm-active-sheet";
import { applyEncounterEvent, getEncounterParticipantUserId } from "@/modules/encounter-state";
import { assertEncounterAnchorsUnchanged } from "@/modules/encounter-state/domain/encounter-state";
import type { EncounterPosition } from "@/modules/encounter-state/domain/types";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { applyRecordedChanges, type RecordedChange } from "@/modules/tabletop-audit/changes";
import { MAX_REVERSAL_ACTIONS, planRedo, planUndo, type UndoSelection } from "@/modules/tabletop-audit/reversal";
import { TabletopError } from "@/services/repository/tabletop-roster";
import { assertTableAccess } from "../../private-table-access";
import {
  auditControlId, auditProjection, isReplayableTabletopChange, parseAuditHead, stageAuditAppend,
  TABLETOP_AUDIT_COLLECTION, TABLETOP_AUDIT_PATCH_LIMIT, TABLETOP_AUDIT_RETENTION,
  tabletopAuditEnabled, type AuditEntry,
} from "../../tabletop-audit-journal";
import { EncounterRouteHttpError, mapStoredEncounter, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";

const headers = { "Cache-Control": "private, no-store" };
const unavailable = () => new EncounterRouteHttpError(404, "Histórico indisponível.");
const invalid = () => new EncounterRouteHttpError(400, "Comando de histórico inválido.");
const conflict = (reason: string) => new EncounterRouteHttpError(409, reason);
const publicIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
type Context = { params: Promise<{ encounterId: string }> };
type Command = { op: "undo"; version: number; selection: UndoSelection } | { op: "redo"; version: number };

function integer(input: unknown): input is number {
  return Number.isSafeInteger(input) && (input as number) >= 0;
}

async function readCommand(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw invalid();
  const bytes = new Uint8Array(4096);
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > bytes.length) {
      void reader.cancel().catch(() => undefined);
      throw invalid();
    }
    bytes.set(value, length);
    length += value.length;
  }
  let input: unknown;
  try { input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, length))); }
  catch { throw invalid(); }
  return parseCommand(input);
}

function parseCommand(input: unknown): Command {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw invalid();
  const row = input as Record<string, unknown>;
  const version = row.version;
  if (!integer(version)) throw invalid();
  if (row.op === "redo" && Object.keys(row).length === 2) return { op: "redo", version };
  if (row.op !== "undo" || Object.keys(row).length !== 3 || !row.selection ||
      typeof row.selection !== "object" || Array.isArray(row.selection)) throw invalid();
  const selection = row.selection as Record<string, unknown>;
  if (selection.mode === "latest" && Object.keys(selection).length === 1)
    return { op: "undo", version, selection: { mode: "latest" } };
  if (Object.keys(selection).length !== 2) throw invalid();
  if (selection.mode === "through" && typeof selection.actionId === "string" && publicIdPattern.test(selection.actionId))
    return { op: "undo", version, selection: { mode: "through", actionId: selection.actionId } };
  if (selection.mode === "selected" && Array.isArray(selection.actionIds) && selection.actionIds.length > 0 &&
      selection.actionIds.length <= MAX_REVERSAL_ACTIONS &&
      selection.actionIds.every((id) => typeof id === "string" && publicIdPattern.test(id)) &&
      new Set(selection.actionIds).size === selection.actionIds.length)
    return { op: "undo", version, selection: { mode: "selected", actionIds: selection.actionIds } };
  throw invalid();
}

async function openTable(
  db: Firestore, tx: Transaction, encounterId: string, user: NonNullable<Awaited<ReturnType<typeof verifyRequest>>>,
) {
  const ref = db.collection("encounters").doc(encounterId);
  const data = (await tx.get(ref)).data();
  if (data?.tabletop !== true || data.status !== "active" || data.adminId !== user.uid || !user.isAdministrator)
    throw unavailable();
  await assertTableAccess(db, tx, data, user, unavailable, true);
  const account = await assertEligibleTabletopAccount(db, tx, user.uid);
  if (!account.administrator) throw unavailable();
  return { ref, current: mapStoredEncounter(encounterId, data), journal: ref.collection(TABLETOP_AUDIT_COLLECTION) };
}

type Row = Omit<AuditEntry, "occurredAt"> & { id: string; publicId?: string; sequence: number; lineage: number; occurredAt: FirebaseFirestore.Timestamp };
function parseRow(snapshot: FirebaseFirestore.QueryDocumentSnapshot): Row {
  const row = snapshot.data() as Row;
  if (row.id !== snapshot.id || row.id !== "entry-" + row.sequence || !integer(row.sequence) ||
      !integer(row.lineage) || !Array.isArray(row.subjectIds)) throw new Error("Invalid tabletop audit entry");
  return row;
}

function subjectReader(db: Firestore, tx: Transaction, table: Awaited<ReturnType<typeof openTable>>, uid: string) {
  const results = new Map<string, Promise<boolean>>();
  return (id: string) => {
    let cached = results.get(id);
    if (!cached) {
      const participants = table.current.state.participants;
      const subject = Object.hasOwn(participants, id) ? participants[id] : undefined;
      cached = !subject ? Promise.resolve(false) : subject.characterId
        ? readOptionalGmTabletopSheet(db, tx, uid, getEncounterParticipantUserId(subject), subject.characterId).then(Boolean)
        : Promise.resolve(subject.kind === "object");
      results.set(id, cached);
    }
    return cached;
  };
}

function hasPublicId(row: Row): row is Row & { publicId: string } {
  return typeof row.publicId === "string" && publicIdPattern.test(row.publicId);
}

function canExpose(row: Row, canRead: ReturnType<typeof subjectReader>) {
  return row.privateRecord || !hasPublicId(row)
    ? Promise.resolve(false)
    : Promise.all(row.subjectIds.map(canRead)).then((subjects) => subjects.every(Boolean));
}

function responseError(error: unknown) {
  if (error instanceof EncounterRouteHttpError || error instanceof TabletopError)
    return NextResponse.json({ message: error.message }, { status: error.status === 403 ? 404 : error.status, headers });
  console.error("[TabletopAudit]", error);
  return NextResponse.json({ message: "Histórico indisponível." }, { status: 500, headers });
}

export async function GET(request: Request, { params }: Context) {
  const user = await verifyRequest(request);
  if (!user || !tabletopAuditEnabled()) return responseError(unavailable());
  try {
    const { encounterId } = await params;
    const search = new URL(request.url).searchParams;
    const before = search.get("before");
    const limit = Number(search.get("limit") ?? 20);
    if ((before !== null && !publicIdPattern.test(before)) || !integer(limit) || limit < 1 || limit > 30) throw invalid();
    const actorId = search.get("actor");
    const role = search.get("role");
    const kind = search.get("kind");
    const subject = search.get("subject");
    const turn = search.get("turn");
    const rawRound = search.get("round");
    const round = rawRound === null ? null : Number(rawRound);
    if ((actorId !== null && (actorId.length < 1 || actorId.length > 128)) ||
        (role !== null && role !== "gm" && role !== "player") ||
        (kind !== null && !/^[a-z0-9-]{1,100}$/.test(kind)) ||
        (subject !== null && (subject.length < 1 || subject.length > 256)) ||
        (turn !== null && (turn.length < 1 || turn.length > 256)) ||
        (round !== null && !integer(round))) throw invalid();
    const db = getAdminDb();
    const result = await db.runTransaction(async (tx) => {
      const table = await openTable(db, tx, encounterId, user);
      const canRead = subjectReader(db, tx, table, user.uid);
      const project = async (row: Row) => {
        if (!hasPublicId(row) || (actorId !== null && row.actor.id !== actorId) ||
            (role !== null && row.actor.role !== role) || (kind !== null && row.kind !== kind) ||
            (round !== null && row.round !== round) || (subject !== null && !row.subjectIds.includes(subject)) ||
            !await canExpose(row, canRead)) return null;
        const activeParticipantId = row.activeParticipantId && await canRead(row.activeParticipantId)
          ? row.activeParticipantId : null;
        if (turn !== null && turn !== activeParticipantId) return null;
        // Raw ordering, lineages and historical canvas identifiers are internal.
        return { id: row.publicId, kind: row.kind, operation: row.operation, actor: row.actor,
          round: row.round, activeParticipantId, occurredAt: row.occurredAt.toDate().toISOString(),
          subjectIds: row.subjectIds, reversible: row.reversible, ...(row.roll ? { roll: row.roll } : {}) };
      };
      let sequence = Number.MAX_SAFE_INTEGER;
      if (before) {
        const cursor = (await tx.get(table.journal.where("publicId", "==", before).limit(1))).docs[0];
        const anchor = cursor ? parseRow(cursor) : null;
        if (!anchor || !await project(anchor)) throw unavailable();
        sequence = anchor.sequence;
      }
      const entries: NonNullable<Awaited<ReturnType<typeof project>>>[] = [];
      let scanned = 0;
      while (scanned < TABLETOP_AUDIT_RETENTION && entries.length <= limit) {
        const batchSize = Math.min(TABLETOP_AUDIT_RETENTION - scanned, Math.max(16, limit + 1));
        const batch = await tx.get(table.journal.orderBy("entrySequence", "desc").startAfter(sequence).limit(batchSize));
        const rows = batch.docs.map(parseRow);
        for (const entry of await Promise.all(rows.map(project))) if (entry) entries.push(entry);
        if (rows.length < batchSize) break;
        sequence = rows.at(-1)!.sequence;
        scanned += rows.length;
      }
      const page = entries.slice(0, limit);
      return { version: table.current.version, entries: page,
        before: entries.length > limit ? page.at(-1)?.id ?? null : null };
    }, { readOnly: true });
    return NextResponse.json(result, { headers });
  } catch (error) {
    return responseError(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  const user = await verifyRequest(request);
  if (!user || !tabletopAuditEnabled()) return responseError(unavailable());
  try {
    const command = await readCommand(request);
    const { encounterId } = await params;
    const db = getAdminDb();
    const result = await db.runTransaction(async (tx) => {
      const table = await openTable(db, tx, encounterId, user);
      const { current, journal } = table;
      if (current.version !== command.version) throw conflict("A versão da mesa mudou.");
      const head = parseAuditHead((await tx.get(journal.doc(auditControlId))).data());
      if (head.tableVersion !== current.version) throw conflict("A versão atual não tem histórico reversível completo.");
      if (current.state.standaloneAdventure) throw conflict("Histórico de aventuras vinculadas ainda não pode ser revertido.");
      try { assertEncounterMutationAllowed(current.state); }
      catch { throw conflict("Conclua a ação pendente antes de reverter a mesa."); }
      const retained = await tx.get(journal.orderBy("entrySequence", "desc").limit(TABLETOP_AUDIT_RETENTION));
      const rows = retained.docs.map(parseRow).filter(({ sequence }) => sequence > head.fence);
      const inactive = new Set(head.inactive);
      const entries = rows.filter(({ operation }) => operation === "action");
      const canRead = subjectReader(db, tx, table, user.uid);
      const select = async (publicId: string) => {
        const row = entries.find((entry) => entry.publicId === publicId);
        if (!row || !await canExpose(row, canRead)) throw unavailable();
        return row.id;
      };
      let selection: UndoSelection = { mode: "latest" };
      if (command.op === "undo" && command.selection.mode === "through")
        selection = { mode: "through", actionId: await select(command.selection.actionId) };
      if (command.op === "undo" && command.selection.mode === "selected")
        selection = { mode: "selected", actionIds: await Promise.all(command.selection.actionIds.map(select)) };
      const history = entries.map((row) => {
        const changes: RecordedChange[] = row.patch && Buffer.byteLength(row.patch) <= TABLETOP_AUDIT_PATCH_LIMIT
          ? JSON.parse(row.patch) : [];
        const valid = Array.isArray(changes) && changes.length > 0 && row.subjectIds.length === 1 &&
          changes.every((change) => isReplayableTabletopChange(row.kind, change, row.subjectIds[0]!));
        return { id: row.id, sequence: row.sequence, active: !inactive.has(row.sequence), changes: valid ? changes : [],
          reversible: row.reversible && valid, barrier: row.barrier || (row.reversible && !valid) };
      });
      const projection = auditProjection(current.state, current.session);
      const lastUndo = rows.find((row) => row.sequence === head.redoStack.at(-1));
      const planned = command.op === "undo" ? planUndo(projection, history, selection)
        : lastUndo?.operation === "undo" && lastUndo.actionIds
          ? planRedo(projection, history, { id: lastUndo.id, lineage: lastUndo.lineage, actionIds: lastUndo.actionIds }, head.lineage)
          : { ok: false as const, reason: "nothing-to-redo" };
      // Don't disclose IDs from conflicts involving a now-hidden sheet.
      if (!planned.ok) {
        const failedAt = "actionId" in planned ? entries.find(({ id }) => id === planned.actionId) : undefined;
        if (failedAt && !await canExpose(failedAt, canRead)) throw unavailable();
        return { failure: planned.reason } as const;
      }

      const selected = entries.filter(({ id }) => planned.actionIds.includes(id));
      const subjects = [...new Set(selected.flatMap(({ subjectIds }) => subjectIds))];
      if (!(await Promise.all(selected.map((row) => canExpose(row, canRead)))).every(Boolean)) throw unavailable();
      let state = current.state;
      try {
        // Replay each accepted transition in its original or reversed order.
        // Intermediate locks still apply; final-position-only replay could skip them.
        for (const id of planned.actionIds) {
          const action = selected.find((row) => row.id === id);
          const changes = history.find((row) => row.id === id)?.changes;
          const participantId = action?.subjectIds[0];
          if (!action || !changes || !participantId) throw new Error("Missing audited transition");
          const result = applyRecordedChanges(auditProjection(state, current.session), changes, command.op);
          if (!result.ok) throw new Error("State changed");
          const targetState = result.value.state as unknown as typeof state;
          const target = targetState.participants[participantId];
          const beforeTransition = state;
          if (action.kind === "set-position") {
            state = applyEncounterEvent(state, { type: "set-position", participantId,
              position: (target?.position as EncounterPosition | undefined) ?? null }, current.session).state;
          } else if (action.kind === "set-position-lock") {
            const field = changes[0]?.path[3] === "vehiclePositionLocked" ? "vehiclePositionLocked" : "positionLocked";
            state = applyEncounterEvent(state, { type: "set-position-lock", participantId,
              anchor: field === "positionLocked" ? "token" : "remote-vehicle", locked: target?.[field] === true,
              expectedVersion: current.version }, current.session).state;
          } else throw new Error("Unsupported action");
          assertEncounterAnchorsUnchanged(beforeTransition, state);
          if (!isDeepStrictEqual(auditProjection(state, current.session), result.value)) throw new Error("Unexpected side effect");
        }
        if (!isDeepStrictEqual(auditProjection(state, current.session), planned.value)) throw new Error("Unexpected final state");
      } catch {
        throw conflict("A posição não pode ser restaurada sem alterar outras ações.");
      }

      const updatedAt = new Date();
      const version = current.version + 1;
      const nextSequence = head.sequence + 1;
      const undo = command.op === "undo";
      for (const { sequence } of selected) {
        if (undo) inactive.add(sequence);
        else inactive.delete(sequence);
      }
      const append = stageAuditAppend(tx, journal, head, {
        operation: command.op, kind: command.op, actionIds: planned.actionIds,
        ...(undo || !lastUndo ? {} : { undoId: lastUndo.id }), tableId: encounterId,
        actor: { id: user.uid, role: "gm" }, subjectIds: subjects, round: current.state.round,
        activeParticipantId: current.state.activeParticipantId ?? null, expectedTableVersion: current.version,
        committedTableVersion: version, occurredAt: updatedAt, reversible: false, barrier: false,
      }, { fence: head.fence, lineage: head.lineage, inactive: [...inactive], receipts: head.receipts,
        redoStack: undo ? [...head.redoStack, nextSequence] : head.redoStack.slice(0, -1) });
      tx.update(table.ref, { state, version, updatedAt });
      return { version, id: append() };
    });
    if ("failure" in result) return NextResponse.json({ reason: result.failure }, { status: 409, headers });
    return NextResponse.json(result, { headers });
  } catch (error) {
    return responseError(error);
  }
}
