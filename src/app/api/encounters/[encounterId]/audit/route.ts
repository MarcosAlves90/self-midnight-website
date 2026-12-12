import { isDeepStrictEqual } from "node:util";
import { NextResponse } from "next/server";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { assertEligibleTabletopAccount } from "@/lib/tabletop-account-access";
import { readOptionalGmTabletopSheet } from "@/lib/tabletop-gm-active-sheet";
import { applyEncounterEvent, getEncounterParticipantUserId } from "@/modules/encounter-state";
import type { EncounterPosition } from "@/modules/encounter-state/domain/types";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { describeChanges, type RecordedChange } from "@/modules/tabletop-audit/changes";
import { MAX_REVERSAL_ACTIONS, planRedo, planUndo, type UndoSelection } from "@/modules/tabletop-audit/reversal";
import { TabletopError } from "@/services/repository/tabletop-roster";
import { assertTableAccess } from "../../private-table-access";
import {
  auditControlId, auditProjection, isPositionChange, parseAuditHead, stageAuditAppend,
  TABLETOP_AUDIT_COLLECTION, TABLETOP_AUDIT_PATCH_LIMIT, TABLETOP_AUDIT_RETENTION,
  tabletopAuditEnabled, type AuditEntry,
} from "../../tabletop-audit-journal";
import { EncounterRouteHttpError, mapStoredEncounter, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";

const headers = { "Cache-Control": "private, no-store" };
const unavailable = () => new EncounterRouteHttpError(404, "Histórico indisponível.");
const invalid = () => new EncounterRouteHttpError(400, "Comando de histórico inválido.");
const conflict = (reason: string) => new EncounterRouteHttpError(409, reason);
const entryId = /^entry-[1-9][0-9]{0,15}$/;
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
  if (selection.mode === "through" && typeof selection.actionId === "string" && entryId.test(selection.actionId))
    return { op: "undo", version, selection: { mode: "through", actionId: selection.actionId } };
  if (selection.mode === "selected" && Array.isArray(selection.actionIds) && selection.actionIds.length > 0 &&
      selection.actionIds.length <= MAX_REVERSAL_ACTIONS &&
      selection.actionIds.every((id) => typeof id === "string" && entryId.test(id)) &&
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

type Row = AuditEntry & { id: string; sequence: number; lineage: number; occurredAt: FirebaseFirestore.Timestamp };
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
    const before = Number(search.get("before") ?? Number.MAX_SAFE_INTEGER);
    const limit = Number(search.get("limit") ?? 20);
    if (!integer(before) || before < 1 || !integer(limit) || limit < 1 || limit > 30) throw invalid();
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
      // The control row has no entrySequence. A single cursor bounds stored rows scanned,
      // even if eligibility redacts all entries from this result.
      const page = await tx.get(table.journal.orderBy("entrySequence", "desc").startAfter(before).limit(limit + 1));
      const rows = page.docs.slice(0, limit).map(parseRow);
      const entries = await Promise.all(rows.map(async (row) => {
        if (row.privateRecord || (actorId !== null && row.actor.id !== actorId) ||
            (role !== null && row.actor.role !== role) || (kind !== null && row.kind !== kind) ||
            (round !== null && row.round !== round) || (subject !== null && !row.subjectIds.includes(subject)) ||
            !(await Promise.all(row.subjectIds.map(canRead))).every(Boolean)) return null;
        const activeParticipantId = row.activeParticipantId && await canRead(row.activeParticipantId)
          ? row.activeParticipantId : null;
        if (turn !== null && turn !== activeParticipantId) return null;
        return { id: row.id, sequence: row.sequence, kind: row.kind, operation: row.operation, actor: row.actor,
          round: row.round, activeParticipantId, occurredAt: row.occurredAt.toDate().toISOString(),
          subjectIds: row.subjectIds, reversible: row.reversible, lineage: row.lineage, ...(row.roll ? { roll: row.roll } : {}), ...(row.objects?.length ? { objects: row.objects } : {}) };
      }));
      return { version: table.current.version, entries: entries.filter((row) => row !== null),
        before: page.size > limit ? rows.at(-1)?.sequence ?? null : null };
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
      const history = entries.map((row) => {
        const changes: RecordedChange[] = row.patch && Buffer.byteLength(row.patch) <= TABLETOP_AUDIT_PATCH_LIMIT
          ? JSON.parse(row.patch) : [];
        const valid = Array.isArray(changes) && changes.length > 0 && row.subjectIds.length === 1 &&
          changes.every((change) => isPositionChange(change, row.subjectIds[0]!, "position"));
        return { id: row.id, sequence: row.sequence, active: !inactive.has(row.sequence), changes: valid ? changes : [],
          reversible: row.reversible && valid, barrier: row.barrier || (row.reversible && !valid) };
      });
      const projection = auditProjection(current.state, current.session);
      const lastUndo = rows.find((row) => row.sequence === head.redoStack.at(-1));
      const planned = command.op === "undo" ? planUndo(projection, history, command.selection)
        : lastUndo?.operation === "undo" && lastUndo.actionIds
          ? planRedo(projection, history, { id: lastUndo.id, lineage: lastUndo.lineage, actionIds: lastUndo.actionIds }, head.lineage)
          : { ok: false as const, reason: "nothing-to-redo" };
      // Don't disclose IDs from conflicts involving a now-hidden sheet.
      if (!planned.ok) return { failure: planned.reason } as const;

      const selected = entries.filter(({ id }) => planned.actionIds.includes(id));
      const subjects = [...new Set(selected.flatMap(({ subjectIds }) => subjectIds))];
      const canRead = subjectReader(db, tx, table, user.uid);
      if (!(await Promise.all(subjects.map(canRead))).every(Boolean)) throw unavailable();
      let state = current.state;
      try {
        // Re-run the canonical movement reducer, preserving locks and validating positions.
        // Only proceed if it yields exactly the previously recorded outcome, with no new side effects.
        const updates = describeChanges(projection, planned.value);
        if (updates.some((change) => !subjects.some((id) => isPositionChange(change, id, "position"))))
          throw new Error("Unsupported movement");
        const targetState = planned.value.state as unknown as typeof state;
        for (const id of subjects) {
          if (isDeepStrictEqual(state.participants[id]?.position, targetState.participants[id]?.position)) continue;
          state = applyEncounterEvent(state, { type: "set-position", participantId: id,
            position: (targetState.participants[id]?.position as EncounterPosition | undefined) ?? null }, current.session).state;
        }
        if (!isDeepStrictEqual(auditProjection(state, current.session), planned.value)) throw new Error("State changed");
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
