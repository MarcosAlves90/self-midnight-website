import { NextResponse } from "next/server";
import { FieldPath, type Firestore, type Transaction } from "firebase-admin/firestore";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter, normalizeIdentity } from "@/lib/mappers/character-mapper";
import { assertEligibleTabletopAccount, canReadTabletopOwnedSheet, isTabletopAccountDocumentId, readTabletopOwnedSheet, type TabletopFolderVisibilityCache } from "@/lib/tabletop-account-access";
import type { TabletopAccountDirectory, TabletopAccountSheet, TabletopAccountSheetView } from "@/lib/tabletop-account-contract";
import { getAdvantageDefinition } from "@/modules/advantages/catalog";
import { canManageEncounter } from "@/services/repository/encounter-repo";
import { inviteToTabletop, TabletopError } from "@/services/repository/tabletop-roster";
import { verifyRequest } from "../../encounter-route-support";
import { mapStoredEncounter } from "../../../encounter-document";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
type Input =
  | { action: "find"; email: string }
  | { action: "directory"; query: string; cursor?: string }
  | { action: "add" | "sheets"; userId: string }
  | { action: "sheet"; userId: string; characterId: string };

function parseInput(value: unknown): Input {
  if (typeof value !== "object" || !value || Array.isArray(value)) throw new TabletopError(400, "Consulta inválida.");
  const input = value as Record<string, unknown>, keys = Object.keys(input).length;
  if (input.action === "directory" && Object.keys(input).every((key) => ["action", "query", "cursor"].includes(key)) &&
      typeof input.query === "string" && input.query.length <= 80 &&
      (input.cursor === undefined || isTabletopAccountDocumentId(input.cursor))) {
    return { action: "directory", query: input.query.trim(), ...(input.cursor ? { cursor: input.cursor } : {}) };
  }
  if (input.action === "find" && keys === 2 && typeof input.email === "string") {
    const email = input.email.trim().toLowerCase();
    if (email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { action: "find", email };
    throw new TabletopError(400, "Informe o e-mail exato da conta.");
  }
  if (isTabletopAccountDocumentId(input.userId)) {
    if (keys === 2 && (input.action === "add" || input.action === "sheets"))
      return { action: input.action, userId: input.userId };
    if (keys === 3 && input.action === "sheet" && isTabletopAccountDocumentId(input.characterId))
      return { action: "sheet", userId: input.userId, characterId: input.characterId };
  }
  throw new TabletopError(400, "Consulta inválida.");
}

type Account = Pick<TabletopAccountSheet, "userId" | "displayName" | "identifier">;
function summarize(account: Account, characterId: string, data: Record<string, unknown>): TabletopAccountSheet {
  const identity = normalizeIdentity((data.identity as Record<string, unknown>) || data);
  const label = (identity.heroName.trim() || identity.name.trim() || "Ficha sem nome").slice(0, 120);
  const { userId, displayName, identifier } = account;
  return { userId, displayName, identifier, characterId, label,
    ...(identity.profileImage?.startsWith("https://res.cloudinary.com/") ? { portrait: identity.profileImage } : {}) };
}

function readOnlyView(account: Account, characterId: string, data: Record<string, unknown>): TabletopAccountSheetView {
  const sheet = mapFirestoreToCharacter(characterId, data);
  return {
    ...summarize(account, characterId, data), powerLevel: sheet.status.powerLevel,
    attributes: sheet.attributes.map(({ name, value }) => ({ label: name, rank: value })),
    skills: sheet.skills.filter(({ value, others }) => value || others)
      .map(({ name, value, others }) => ({ label: name, rank: (value ?? 0) + (others ?? 0) })),
    defenses: Object.entries(sheet.defenses ?? {}).map(([label, rank]) => ({ label, rank })),
    powers: sheet.powers.map(({ name }) => name).filter((name): name is string => typeof name === "string"),
    advantages: sheet.advantages.flatMap(({ advantageId, ranks }) => {
      const entry = getAdvantageDefinition(advantageId);
      return entry ? [entry.name + (ranks > 1 ? " " + ranks : "")] : [];
    }),
  };
}

const SCAN_LIMIT = 60;
const RESULT_LIMIT = 12;
const fold = (name: string) => name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");

async function listEligibleAccounts(
  db: Firestore, tx: Transaction, input: Extract<Input, { action: "directory" }>, members: ReadonlySet<string>,
): Promise<TabletopAccountDirectory> {
  // Existing profiles have no normalized-name index. Keep each scan bounded and resumable.
  let page = db.collection("users").orderBy(FieldPath.documentId()).select("displayName", "disabled");
  if (input.cursor) page = page.startAfter(input.cursor);
  const { docs } = await tx.get(page.limit(SCAN_LIMIT + 1));
  const needle = fold(input.query);
  const accounts: TabletopAccountDirectory["accounts"] = [];
  let examined = 0;
  while (examined < Math.min(SCAN_LIMIT, docs.length) && accounts.length < RESULT_LIMIT) {
    const row = docs[examined++];
    const data = row.data();
    const name = typeof data.displayName === "string" ? data.displayName.trim().slice(0, 80) : "";
    // Directory projections never include contact addresses (even if stored as a display name).
    if (!name || name.includes("@") || data.disabled === true || !fold(name).includes(needle)) continue;
    try {
      const { userId, displayName, identifier } = await assertEligibleTabletopAccount(db, tx, row.id);
      if (displayName.includes("@")) continue;
      accounts.push({ userId, displayName, identifier, member: members.has(userId) });
    } catch (error) {
      if (!(error instanceof TabletopError) || ![404, 409].includes(error.status)) throw error;
    }
  }
  accounts.sort((a, b) => a.displayName.localeCompare(b.displayName, "pt-BR") || a.identifier.localeCompare(b.identifier));
  return { accounts, ...(examined && examined < docs.length ? { nextCursor: docs[examined - 1].id } : {}) };
}

const headers = { "Cache-Control": "private, no-store" };

export async function POST(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return NextResponse.json({ message: "Usuário não autenticado." }, { status: 401, headers });
  if (!actor.isAdministrator)
    return NextResponse.json({ message: "Somente um mestre pode gerenciar participantes e consultar outras fichas." }, { status: 403, headers });

  try {
    const input = parseInput(await request.json().catch(() => null));
    const { encounterId } = await params;
    const db = getAdminDb();
    const ref = db.collection("encounters").doc(encounterId);
    const result = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new TabletopError(404, "Mesa não encontrada.");
      const table = mapStoredEncounter(snapshot.id, snapshot.data()!);
      if (!table.tabletop || table.status !== "active") throw new TabletopError(409, "A mesa não está disponível.");
      const currentActor = await assertEligibleTabletopAccount(db, transaction, actor.uid);
      if (!canManageEncounter(table, actor.uid, currentActor.administrator))
        throw new TabletopError(403, "Somente um mestre pode gerenciar participantes e consultar outras fichas.");

      if (input.action === "directory")
        return listEligibleAccounts(db, transaction, input, new Set([table.adminId, ...table.participantUserIds]));

      const resolveEmail = async (email: string) => {
        try { return (await getAdminAuth().getUserByEmail(email)).uid; }
        catch (cause) {
          if ((cause as { code?: string }).code === "auth/user-not-found")
            throw new TabletopError(404, "Conta não encontrada. Confira o e-mail informado.");
          throw cause;
        }
      };
      const uid = input.action === "find" ? await resolveEmail(input.email) : input.userId;
      const { userId, displayName, identifier } = uid === actor.uid ? currentActor :
        await assertEligibleTabletopAccount(db, transaction, uid);
      const account = { userId, displayName, identifier };
      if (input.action === "find")
        return { account: { ...account, member: uid === table.adminId || table.participantUserIds.includes(uid) } };
      if (input.action === "add") {
        const updated = inviteToTabletop(table, uid);
        const added = updated !== table;
        if (added) transaction.update(ref, {
          participantUserIds: updated.participantUserIds, version: updated.version, updatedAt: updated.updatedAt,
        });
        return { added };
      }
      if (input.action === "sheet") {
        const sheet = await readTabletopOwnedSheet(db, transaction, uid, input.characterId, actor.uid);
        return { sheet: readOnlyView(account, sheet.id, sheet.data()!) };
      }
      const sheets = await transaction.get(db.collection("users").doc(uid).collection("characters"));
      const visibilityCache: TabletopFolderVisibilityCache = new Map();
      const visible = await Promise.all(sheets.docs.map(async (entry) => {
        const data = entry.data();
        return await canReadTabletopOwnedSheet(db, transaction, uid, actor.uid, data, visibilityCache)
          ? [summarize(account, entry.id, data)] : [];
      }));
      return { sheets: visible.flat().sort((a, b) => a.label.localeCompare(b.label, "pt-BR") || a.characterId.localeCompare(b.characterId)) };
    });
    return NextResponse.json(result, { headers });
  } catch (error) {
    if (error instanceof TabletopError) return NextResponse.json({ message: error.message }, { status: error.status, headers });
    console.error("[Tabletop accounts] request failed", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ message: "Não foi possível consultar ou atualizar esta conta." }, { status: 500, headers });
  }
}
