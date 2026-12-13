import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import { assertEligibleTabletopAccount, isTabletopAccountDocumentId } from "@/lib/tabletop-account-access";
import { tabletopPersonalPreference } from "@/lib/tabletop-personal-preference-storage";
import { defaultTabletopPersonalPreferences, parseTabletopPersonalPreferences } from "@/lib/tabletop-personal-preference-values";
import { TabletopError } from "@/services/repository/tabletop-roster";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const response = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
const invalid = () => response({ message: "Preferência pessoal inválida." }, 400);

async function readPatch(request: Request) {
  if (request.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") return;
  const reader = request.body?.getReader();
  if (!reader) return;
  const bytes = new Uint8Array(256);
  let length = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      if (length + next.value.length > bytes.length) { void reader.cancel().catch(() => {}); return; }
      bytes.set(next.value, length);
      length += next.value.length;
    }
    return parseTabletopPersonalPreferences(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, length))));
  } catch { return undefined; }
  finally { reader.releaseLock(); }
}

async function dispatch(request: Request, write: boolean) {
  const credential = request.headers.get("Authorization");
  if (!credential || !/^Bearer [^\s]+$/.test(credential))
    return response({ message: "Sessão inválida." }, 401);
  let auth: ReturnType<typeof getAdminAuth>;
  try { auth = getAdminAuth(); }
  catch { return response({ message: "Não foi possível acessar suas preferências pessoais." }, 503); }
  const identity = await auth.verifyIdToken(credential.slice(7), true).catch(() => null);
  if (!identity || !isTabletopAccountDocumentId(identity.uid))
    return response({ message: "Sessão inválida." }, 401);
  if (new URL(request.url).search || (!write && request.body !== null)) return invalid();
  const change = write ? await readPatch(request) : undefined;
  if (write && !change) return invalid();

  try {
    const db = getAdminDb();
    const prefs = tabletopPersonalPreference(db, identity.uid);
    const stored = await db.runTransaction(async (transaction) => {
      await assertEligibleTabletopAccount(db, transaction, identity.uid, true);
      if (change) {
        transaction.set(prefs, change, { merge: true });
        return change;
      }
      const prior = (await transaction.get(prefs)).data();
      return prior?.showObjectActionButtons === true ? { showObjectActionButtons: true } : defaultTabletopPersonalPreferences;
    }, write ? undefined : { readOnly: true });
    return response(stored);
  } catch (error) {
    return error instanceof TabletopError
      ? response({ message: "Preferências pessoais indisponíveis para esta conta." }, error.status)
      : response({ message: "Não foi possível acessar suas preferências pessoais." }, 503);
  }
}

export const GET = (request: Request) => dispatch(request, false);
export const PATCH = (request: Request) => dispatch(request, true);
