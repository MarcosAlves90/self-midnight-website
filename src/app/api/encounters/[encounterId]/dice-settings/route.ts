import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { assertEligibleTabletopAccount, isTabletopAccountDocumentId } from "@/lib/tabletop-account-access";
import { TabletopError } from "@/services/repository/tabletop-roster";
import { parseDiceSettingsCommand, type DiceSettingsCommand, type TableDiceSettings } from "@/modules/tabletop-dice/settings";
import { diceTablePreference, diceViewerPreference } from "@/lib/tabletop-dice-storage";
import { diceUnavailable, readDiceTableAccess } from "../../tabletop-dice-settings";
import { EncounterRouteHttpError, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
const headers = { "Cache-Control": "private, no-store" };
const invalid = () => new EncounterRouteHttpError(400, "Preferência de dados inválida.");

async function parseCommand(request: Request): Promise<DiceSettingsCommand> {
  const reader = request.body?.getReader();
  if (!reader) throw invalid();
  const bytes = new Uint8Array(1024);
  let length = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      if (next.value.length + length > bytes.length) {
        void reader.cancel().catch(() => undefined);
        throw new EncounterRouteHttpError(413, "Preferência de dados muito grande.");
      }
      bytes.set(next.value, length);
      length += next.value.length;
    }
    const input = parseDiceSettingsCommand(JSON.parse(new TextDecoder().decode(bytes.subarray(0, length))));
    if (!input) throw invalid();
    return input;
  } catch (error) {
    if (error instanceof SyntaxError) throw invalid();
    throw error;
  } finally {
    reader.releaseLock();
  }
}

async function dispatch(request: Request, { params }: Context, write: boolean) {
  const actor = await verifyRequest(request);
  if (!actor) return NextResponse.json({ message: "Sessão inválida." }, { status: 401, headers });
  try {
    const { encounterId } = await params;
    if (!isTabletopAccountDocumentId(encounterId)) throw diceUnavailable();
    const command = write ? await parseCommand(request) : undefined;
    const list = !write && new URL(request.url).searchParams.get("participants") === "1";
    const db = getAdminDb();
    const table = db.collection("encounters").doc(encounterId);
    const prefs = await db.runTransaction(async (tx): Promise<TableDiceSettings | undefined> => {
      const { roster, canManage } = await readDiceTableAccess(db, tx, table, actor);
      if ((list || (command && command.type !== "viewer")) && !canManage) throw diceUnavailable();
      const globalRef = diceViewerPreference(db, actor.uid);
      const localRef = diceTablePreference(table, actor.uid);
      if (command?.type === "viewer") {
        tx.set(globalRef, { enabled: command.enabled }, { merge: true });
        return;
      }
      if (command?.type === "own-sharing") {
        tx.set(globalRef, { shareOwnRolls: command.enabled }, { merge: true });
        return;
      }
      if (command?.type === "eligibility") {
        if (!roster.includes(command.userId)) throw diceUnavailable();
        try {
          const account = await assertEligibleTabletopAccount(db, tx, command.userId, true);
          if (account.administrator) throw diceUnavailable();
        } catch (error) {
          if (error instanceof TabletopError) throw diceUnavailable();
          throw error;
        }
        tx.set(diceTablePreference(table, command.userId), { eligible: command.enabled }, { merge: true });
        return;
      }
      const [global, local, ...details] = await tx.getAll(globalRef, localRef,
        ...(list ? roster.flatMap((uid) => [db.collection("users").doc(uid), diceTablePreference(table, uid)]) : []));
      return {
        viewerEnabled: global.data()?.enabled === true,
        eligible: local.data()?.eligible !== false,
        ownSharing: canManage && global.data()?.shareOwnRolls === true,
        canManage,
        ...(list ? { participants: roster.map((userId, index) => {
          const profile = details[2 * index].data();
          const displayName = typeof profile?.displayName === "string" ? profile.displayName.trim().slice(0, 80) : "";
          return { userId, displayName: displayName || "Participante", eligible: details[2 * index + 1].data()?.eligible !== false };
        }) } : {}),
      };
    }, write ? undefined : { readOnly: true });
    return write ? new Response(null, { status: 204, headers }) : NextResponse.json(prefs, { headers });
  } catch (error) {
    if (error instanceof EncounterRouteHttpError) return NextResponse.json({ message: error.message }, { status: error.status, headers });
    console.error("[TabletopDice] Settings request failed", error);
    return NextResponse.json({ message: "Preferências de dados indisponíveis." }, { status: 500, headers });
  }
}

export const GET = (request: Request, context: Context) => dispatch(request, context, false);
export const PATCH = (request: Request, context: Context) => dispatch(request, context, true);
