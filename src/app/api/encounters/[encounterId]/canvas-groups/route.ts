import { prepareCanvasAudit } from "../../canvas-audit";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { AccountErasureWriteLocked, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { assertEligibleTabletopAccount } from "@/lib/tabletop-account-access";
import { groupMemberKey, maxTabletopGroups, parseTabletopGroupCommand, projectTabletopGroups, sameGroupMembers } from "@/lib/tabletop-groups";
import { artImages, type MapArtImage, type MapArtImageManifest, type MapArtStroke, type MapArtTextManifest } from "@/lib/tabletop-map-art";
import { assertEncounterMutationAllowed, EncounterMutationBlockedError } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { listGroupableCanvasMembers, planTabletopGroupMove, resolveGroupMembers, type CanvasGroupBoard } from "@/services/repository/tabletop-group-plan";
import { TabletopError } from "@/services/repository/tabletop-roster";
import { readPrivateTableAccess } from "../../private-table-access";
import { EncounterRouteHttpError, mapStoredEncounter, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
const headers = { "Cache-Control": "private, no-store" };
const unavailable = () => new EncounterRouteHttpError(404, "Mesa indisponível.");
const conflict = () => new EncounterRouteHttpError(409, "O grupo ou a mesa mudou. Selecione as peças novamente.");

async function readCommand(request: Request) {
  const invalid = () => new EncounterRouteHttpError(400, "Comando de agrupamento inválido.");
  const reader = request.body?.getReader();
  if (!reader) throw invalid();
  const bytes = new Uint8Array(24_576);
  let length = 0;
  try {
    for (;;) {
      const frame = await reader.read();
      if (frame.done) break;
      if (length + frame.value.byteLength > bytes.length) {
        void reader.cancel().catch(() => undefined);
        throw new EncounterRouteHttpError(413, "Seleção grande demais.");
      }
      bytes.set(frame.value, length);
      length += frame.value.byteLength;
    }
  } finally { reader.releaseLock(); }
  let raw: unknown;
  try { raw = JSON.parse(new TextDecoder().decode(bytes.subarray(0, length))); }
  catch { throw invalid(); }
  const command = parseTabletopGroupCommand(raw);
  if (!command) throw invalid();
  return command;
}

async function dispatch(request: Request, { params }: Context, write: boolean) {
  const actor = await verifyRequest(request);
  if (!actor) return NextResponse.json({ message: "Sessão inválida." }, { status: 401, headers });
  try {
    if (write && !actor.isAdministrator) throw unavailable();
    const command = write ? await readCommand(request) : undefined;
    const newId = command?.type === "group" ? randomUUID() : undefined;
    const { encounterId } = await params;
    const db = getAdminDb();
    const table = db.collection("encounters").doc(encounterId);
    const art = table.collection("mapArt");
    const groupDoc = art.doc("groups");
    const imageDoc = art.doc("image");
    const drawingDoc = art.doc("drawing");
    const textDoc = art.doc("text");
    const snapshot = await db.runTransaction(async (transaction) => {
      const raw = (await transaction.get(table)).data();
      if (raw?.tabletop !== true || raw.status !== "active") throw unavailable();
      const access = await readPrivateTableAccess(db, transaction, raw, actor.uid);
      if (access !== null) {
        const owner = access === "owner-gm";
        if (access === "unavailable" || owner !== actor.isAdministrator || (write && !owner)) throw unavailable();
      } else if (write) {
        if (!(await assertEligibleTabletopAccount(db, transaction, actor.uid)).administrator) throw unavailable();
      } else if (!actor.isAdministrator && (!Array.isArray(raw.participantUserIds) || !raw.participantUserIds.includes(actor.uid))) {
        throw unavailable();
      }
      const encounter = mapStoredEncounter(encounterId, raw);
      const savedGroups = (await transaction.get(groupDoc)).data()?.groups;
      // Most tables have no groups; avoid re-reading canvas content on their state updates.
      if (!command && (!Array.isArray(savedGroups) || !savedGroups.length)) return { groups: [], version: encounter.version };
      const [images, drawing, texts] = await transaction.getAll(imageDoc, drawingDoc, textDoc);
      const board: CanvasGroupBoard = {
        encounter,
        images: artImages(images.data() as MapArtImage | MapArtImageManifest | undefined),
        strokes: (drawing.data()?.strokes as MapArtStroke[] | undefined) ?? [],
        texts: (texts.data() as MapArtTextManifest | undefined)?.texts ?? [],
      };
      const eligible = new Set(listGroupableCanvasMembers(board).keys());
      let groups = projectTabletopGroups(savedGroups, eligible);
      if (!command) return { groups, version: encounter.version };
      if (encounter.version !== command.expectedVersion) throw conflict();
      assertEncounterMutationAllowed(encounter.state);
      const associated = command.type === "ungroup" ? groups.find(({ id }) => id === command.id)?.members ?? [] : command.members;
      const groupId = "id" in command ? command.id : newId;
      const audit = await prepareCanvasAudit(transaction, table, raw, actor.uid, "canvas-" + command.type,
        [...associated, ...(groupId ? [{ kind: "group", id: groupId }] : [])], request);
      let next = board;
      if (command.type === "group" && newId) {
        const members = resolveGroupMembers(board, command.members).map(({ id, kind }) => ({ id, kind }));
        const assigned = new Set(groups.flatMap((group) => group.members.map(groupMemberKey)));
        if (members.some((member) => assigned.has(groupMemberKey(member)))) throw conflict();
        if (groups.length >= maxTabletopGroups) throw new EncounterRouteHttpError(409, "A mesa atingiu o limite de grupos.");
        groups = [...groups, { id: newId, members }];
      } else if (command.type === "ungroup" || command.type === "move-group") {
        const selected = groups.find(({ id }) => id === command.id);
        if (!selected) throw conflict();
        if (command.type === "ungroup") {
          groups = groups.filter((group) => group !== selected);
        } else {
          if (!sameGroupMembers(selected.members, command.members)) throw conflict();
          await assertAccountsNotUnderErasure(db, encounter.participantUserIds, transaction);
          next = planTabletopGroupMove(board, command.members, command.offset);
        }
      } else throw conflict();

      const version = encounter.version + 1;
      const patch = { version, updatedAt: new Date(), ...(next.encounter.state === encounter.state ? {} : { state: next.encounter.state }) };
      audit?.capture(patch);
      if (command.type !== "move-group" || next.images !== board.images || next.strokes !== board.strokes || next.texts !== board.texts)
        audit?.markSecondaryWrite();
      transaction.update(table, patch);
      transaction.set(groupDoc, { groups });
      if (next.images !== board.images) transaction.set(imageDoc, { images: next.images });
      if (next.strokes !== board.strokes) transaction.set(drawingDoc, { strokes: next.strokes });
      if (next.texts !== board.texts) transaction.set(textDoc, { texts: next.texts });
      audit?.finish();
      return { groups, version, ...(newId ? { createdId: newId } : {}) };
    }, write ? undefined : { readOnly: true });
    return NextResponse.json(snapshot, { headers });
  } catch (error) {
    if (error instanceof EncounterRouteHttpError || error instanceof TabletopError)
      return NextResponse.json({ message: error.message }, { status: error.status, headers });
    if (error instanceof AccountErasureWriteLocked || error instanceof EncounterMutationBlockedError)
      return NextResponse.json({ message: error.message }, { status: 409, headers });
    return NextResponse.json({ message: "Os grupos da mesa estão indisponíveis." }, { status: 503, headers });
  }
}

export function GET(request: Request, context: Context) { return dispatch(request, context, false); }
export function POST(request: Request, context: Context) { return dispatch(request, context, true); }
