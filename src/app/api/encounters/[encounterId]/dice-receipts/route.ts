import { NextResponse } from "next/server";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEligibleTabletopAccount, isTabletopAccountDocumentId, readTabletopOwnedSheet } from "@/lib/tabletop-account-access";
import { diceTablePreference, diceViewerPreference } from "@/lib/tabletop-dice-storage";
import { TabletopError } from "@/services/repository/tabletop-roster";
import { canPresentDice } from "@/modules/tabletop-dice/presentation-policy";
import { DICE_RECEIPTS, DICE_RECEIPT_LIMIT, encodeDiceCursor, parseDiceCursor, projectDiceReceipt, tabletopDiceAvailable } from "../../tabletop-dice-receipts";
import { diceUnavailable, readDiceTableAccess } from "../../tabletop-dice-settings";
import { EncounterRouteHttpError, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
type Context = { params: Promise<{ encounterId: string }> };

function subjectReader(db: Firestore, tx: Transaction, participants: EncounterState["participants"], viewer: string) {
  const decisions = new Map<string, Promise<boolean>>();
  const lookup = async (id: string) => {
    const subject = Object.hasOwn(participants, id) ? participants[id] : undefined;
    if (!subject) return false;
    if (subject.kind === "object") return true;
    const owner = getEncounterParticipantUserId(subject);
    if (!owner || !subject.characterId || subject.npcCampaignId) return false;
    try {
      await readTabletopOwnedSheet(db, tx, owner, subject.characterId, viewer);
      return true;
    } catch (error) {
      if (error instanceof TabletopError) return false;
      throw error;
    }
  };
  return (id: string) => {
    if (!decisions.has(id)) decisions.set(id, lookup(id));
    return decisions.get(id)!;
  };
}

export async function GET(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return NextResponse.json({ message: "Sessão inválida." }, { status: 401, headers });
  try {
    const { encounterId } = await params;
    if (!isTabletopAccountDocumentId(encounterId)) throw diceUnavailable();
    const token = new URL(request.url).searchParams.get("after");
    const db = getAdminDb();
    const table = db.collection("encounters").doc(encounterId);
    const packet = await db.runTransaction(async (tx) => {
      const { raw, roster, readTime } = await readDiceTableAccess(db, tx, table, actor);
      const version = Number.isSafeInteger(raw.version) && raw.version >= 0 ? raw.version as number : 0;
      const empty = { after: encodeDiceCursor(readTime, version), eligible: false, receipts: [] };
      if (!tabletopDiceAvailable()) return empty;
      const [global, local] = await tx.getAll(diceViewerPreference(db, actor.uid), diceTablePreference(table, actor.uid));
      if (global.data()?.enabled !== true || local.data()?.eligible === false) return empty;
      const after = token && parseDiceCursor(token, readTime, version);
      if (!after) return { ...empty, eligible: true }; // First connect or long disconnect: never replay.
      const allowed = { ...empty, eligible: true, after: encodeDiceCursor(readTime, after.afterVersion) };
      const rows = await tx.get(table.collection(DICE_RECEIPTS).where("occurredAt", ">", after.at)
        .where("occurredAt", "<=", readTime).orderBy("occurredAt", "asc").limit(DICE_RECEIPT_LIMIT));
      const hasSubject = subjectReader(db, tx, raw.state?.participants ?? {}, actor.uid);
      const sharing = new Map<string, Promise<boolean>>();
      const stillSharing = (uid: string) => {
        if (!sharing.has(uid)) sharing.set(uid, (async () => {
          try {
            const account = await assertEligibleTabletopAccount(db, tx, uid, true);
            if (!account.administrator || (raw.hiddenFromOtherAdmins === true && raw.adminId !== uid)) return false;
            return (await tx.get(diceViewerPreference(db, uid))).data()?.shareOwnRolls === true;
          } catch (error) {
            if (error instanceof TabletopError) return false;
            throw error;
          }
        })());
        return sharing.get(uid)!;
      };
      const viewer = { uid: actor.uid, tableAccess: true, viewerPreference: true, tableEligible: true, subjectAccess: true };
      const receipts = await Promise.all(rows.docs.map(async (item) => {
        const data = item.data();
        if (typeof data.version !== "number" || !Number.isSafeInteger(data.version) ||
            data.version <= after.afterVersion || data.version > version) return null;
        const roll = projectDiceReceipt(data);
        if (!roll || !canPresentDice(roll, viewer)) return null;
        if (roll.rollerId !== actor.uid && (roll.rollerRole === "gm" ? !await stillSharing(roll.rollerId) : !roster.includes(roll.rollerId))) return null;
        if (!(await Promise.all(roll.subjectIds.map(hasSubject))).every(Boolean)) return null;
        // Never return timestamps, actor/subject identifiers, or counts of filtered records.
        return { id: roll.id, faces: roll.faces };
      }));
      return { ...allowed, receipts: receipts.filter((receipt) => receipt !== null) };
    }, { readOnly: true });
    return NextResponse.json(packet, { headers });
  } catch (error) {
    if (error instanceof EncounterRouteHttpError) return NextResponse.json({ message: error.message }, { status: error.status, headers });
    console.error("[TabletopDice] Presentation read failed", error);
    return NextResponse.json({ message: "Apresentação de dados indisponível." }, { status: 500, headers });
  }
}
