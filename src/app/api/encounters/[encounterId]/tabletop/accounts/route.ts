import { prepareCombatAudit } from "../../../combat-audit";
import { canOfferTabletopHeroRecovery } from "@/modules/encounter-state/application/tabletop-hero-recovery";
import { hasPendingTabletopFatigueChoice } from "@/modules/encounter-state/application/tabletop-fatigue-choice";
import { getTabletopReactionWindowActors } from "@/modules/encounter-state/application/tabletop-reaction-scope";
import { readGmTabletopParticipantSheet, resolveGmTabletopSheetPerspective, resolveTabletopGmActiveSheet } from "@/lib/tabletop-gm-active-sheet";
import { assertTableAccess } from "../../../private-table-access";
import { NextResponse } from "next/server";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter, normalizeIdentity } from "@/lib/mappers/character-mapper";
import { assertEligibleTabletopAccount, assertTabletopPlayerInvitation, canReadTabletopOwnedSheet, isTabletopAccountDocumentId, projectTabletopInvitableAccounts, readTabletopOwnedSheet, type TabletopFolderVisibilityCache } from "@/lib/tabletop-account-access";
import type { TabletopAccountDirectory, TabletopAccountSheet, TabletopAccountSheetView } from "@/lib/tabletop-account-contract";
import { listTabletopSheetCatalog } from "@/lib/tabletop-sheet-catalog";
import { getAdvantageDefinition } from "@/modules/advantages/catalog";
import { canManageEncounter } from "@/services/repository/encounter-repo";
import { provenTabletopPlayerIds } from "@/lib/tabletop-membership";
import { inviteToTabletop, TabletopError } from "@/services/repository/tabletop-roster";
import { verifyRequest } from "../../encounter-route-support";
import { mapStoredEncounter } from "../../../encounter-document";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
type Input =
  | { action: "find"; email: string }
  | { action: "gm-active-sheet"; expectedVersion: number }
  | { action: "gm-sheet-perspective"; expectedVersion: number; participantId: string }
  | { action: "gm-fatigue-sheet" | "gm-alternate-vehicle-sheet" | "gm-hero-recovery-sheet"; expectedVersion: number; participantId: string }
  | { action: "gm-reaction-sheets"; expectedVersion: number }
  | { action: "gm-interpose-sheets"; expectedVersion: number; windowId: string }
  | { action: "piece-catalog"; query: string; cursor?: string }
  | { action: "directory"; query: string; cursor?: string }
  | { action: "invite-directory"; query: string; cursor?: string }
  | { action: "add" | "sheets"; userId: string }
  | { action: "sheet"; userId: string; characterId: string };

function parseInput(value: unknown): Input {
  if (typeof value !== "object" || !value || Array.isArray(value)) throw new TabletopError(400, "Consulta inválida.");
  const input = value as Record<string, unknown>, keys = Object.keys(input).length;
  if ((input.action === "directory" || input.action === "invite-directory" || input.action === "piece-catalog") && Object.keys(input).every((key) => ["action", "query", "cursor"].includes(key)) &&
      typeof input.query === "string" && input.query.length <= 80 &&
      (input.cursor === undefined || (typeof input.cursor === "string" && /^[\w+/=-]{1,2048}$/.test(input.cursor)))) {
    const page = { query: input.query.trim(), ...(input.cursor ? { cursor: input.cursor } : {}) };
    if (input.action === "directory") return { action: "directory", ...page };
    if (input.action === "invite-directory") return { action: "invite-directory", ...page };
    return { action: "piece-catalog", ...page };
  }
  if (input.action === "gm-active-sheet" && keys === 2 && typeof input.expectedVersion === "number" &&
      Number.isSafeInteger(input.expectedVersion) && input.expectedVersion >= 0)
    return { action: "gm-active-sheet", expectedVersion: input.expectedVersion };
  if (input.action === "gm-sheet-perspective" && keys === 3 && typeof input.expectedVersion === "number" &&
      Number.isSafeInteger(input.expectedVersion) && input.expectedVersion >= 0 && isTabletopAccountDocumentId(input.participantId))
    return { action: "gm-sheet-perspective", expectedVersion: input.expectedVersion, participantId: input.participantId };
  if (input.action === "gm-reaction-sheets" && keys === 2 && typeof input.expectedVersion === "number" &&
      Number.isSafeInteger(input.expectedVersion) && input.expectedVersion > 0)
    return { action: "gm-reaction-sheets", expectedVersion: input.expectedVersion };
  if ((input.action === "gm-fatigue-sheet" || input.action === "gm-alternate-vehicle-sheet" || input.action === "gm-hero-recovery-sheet") &&
      keys === 3 && typeof input.expectedVersion === "number" &&
      Number.isSafeInteger(input.expectedVersion) && input.expectedVersion > 0 && isTabletopAccountDocumentId(input.participantId))
    return { action: input.action, expectedVersion: input.expectedVersion, participantId: input.participantId };
  if (input.action === "gm-interpose-sheets" && keys === 3 && typeof input.expectedVersion === "number" &&
      Number.isSafeInteger(input.expectedVersion) && input.expectedVersion > 0 && isTabletopAccountDocumentId(input.windowId))
    return { action: "gm-interpose-sheets", expectedVersion: input.expectedVersion, windowId: input.windowId };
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
    defenses: Object.entries(sheet.defenses ?? {}).flatMap(([label, rank]) => typeof rank === "number" ? [{ label, rank }] : []),
    powers: sheet.powers.map(({ name }) => name).filter((name): name is string => typeof name === "string"),
    advantages: sheet.advantages.flatMap(({ advantageId, ranks }) => {
      const entry = getAdvantageDefinition(advantageId);
      return entry ? [entry.name + (ranks > 1 ? " " + ranks : "")] : [];
    }),
  };
}

const DIRECTORY_PAGE_SIZE = 12;
const MAX_EMPTY_SEARCH_PAGES = 4;
const fold = (name: string) => name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");

async function listEligibleAccounts(
  db: Firestore, tx: Transaction, input: Extract<Input, { action: "directory" | "invite-directory" }>, members: ReadonlySet<string>,
): Promise<TabletopAccountDirectory> {
  const needle = fold(input.query);
  let cursor = input.cursor;
  // Search past empty Auth pages without turning a single request into an unbounded account scan.
  for (let scanned = 0; scanned < (needle || input.action === "invite-directory" ? MAX_EMPTY_SEARCH_PAGES : 1); scanned++) {
    const { users, pageToken } = await getAdminAuth().listUsers(DIRECTORY_PAGE_SIZE, cursor).catch((error: { code?: string }) => {
      if (error.code === "auth/invalid-page-token") throw new TabletopError(400, "Página de contas inválida.");
      throw error;
    });
    const eligible = input.action === "invite-directory"
      ? await projectTabletopInvitableAccounts(db, tx, users, members)
      : (await Promise.all(users.map(async ({ uid, disabled }) => {
          if (disabled || !isTabletopAccountDocumentId(uid)) return null;
          try { return await assertEligibleTabletopAccount(db, tx, uid); }
          catch (error) {
            if (!(error instanceof TabletopError) || ![404, 409].includes(error.status)) throw error;
            return null;
          }
        }))).filter((row) => row !== null);
    const accounts = eligible.flatMap(({ userId, displayName, identifier }) => {
      const name = displayName.includes("@") ? "Conta do MidNight" : displayName;
      return fold(name).includes(needle) ? [{ userId, displayName: name, identifier, member: members.has(userId) }] : [];
    });
    if (accounts.length || !pageToken) {
      accounts.sort((a, b) => a.displayName.localeCompare(b.displayName, "pt-BR") || a.identifier.localeCompare(b.identifier));
      return { accounts, ...(pageToken ? { nextCursor: pageToken } : {}) };
    }
    cursor = pageToken;
  }
  return { accounts: [], ...(cursor ? { nextCursor: cursor } : {}) };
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
      await assertTableAccess(db, transaction, snapshot.data(), actor, () => new TabletopError(404, "Mesa não encontrada."));
      const table = mapStoredEncounter(snapshot.id, snapshot.data()!);
      if (!table.tabletop || table.status !== "active") throw new TabletopError(409, "A mesa não está disponível.");
      if (input.action === "gm-fatigue-sheet" || input.action === "gm-alternate-vehicle-sheet" || input.action === "gm-hero-recovery-sheet") {
        if (!canManageEncounter(table, actor.uid, actor.isAdministrator) || input.expectedVersion !== table.version ||
            (input.action === "gm-fatigue-sheet" && !hasPendingTabletopFatigueChoice(table, input.participantId)) ||
            (input.action === "gm-hero-recovery-sheet" && !canOfferTabletopHeroRecovery(table, input.participantId)))
          return { participantId: null };
        const allowed = await readGmTabletopParticipantSheet(db, transaction, table, actor.uid, input.participantId);
        return { participantId: allowed?.participantId ?? null };
      }
      if (input.action === "gm-sheet-perspective") {
        if (!canManageEncounter(table, actor.uid, actor.isAdministrator)) return { participantId: null };
        return { participantId: await resolveGmTabletopSheetPerspective(
          db, transaction, table, actor.uid, input.participantId, input.expectedVersion,
        ) };
      }
      if (input.action === "gm-active-sheet") {
        if (!canManageEncounter(table, actor.uid, actor.isAdministrator))
          return { participantId: null };
        const participantId = await resolveTabletopGmActiveSheet(
          db, transaction, table, actor.uid, table.state.activeParticipantId, input.expectedVersion,
        );
        return { participantId };
      }
      if (input.action === "gm-reaction-sheets") {
        const actors = input.expectedVersion === table.version ? getTabletopReactionWindowActors(table.state, table.version) : {};
        const eligible = await Promise.all(Object.entries(actors).map(async ([type, id]) => {
          const sheet = await readGmTabletopParticipantSheet(db, transaction, table, actor.uid, id);
          return sheet ? [type, id] as const : null;
        }));
        return { actors: Object.fromEntries(eligible.filter((row) => row !== null)) };
      }
      if (input.action === "gm-interpose-sheets") {
        const window = table.state.interposeWindow;
        if (input.expectedVersion !== table.version || window?.id !== input.windowId ||
            window.round !== table.state.round || table.state.activeParticipantId !== window.hit.actorId)
          return { participantIds: [] };
        const participantIds = [];
        for (const id of new Set(window.eligibleIds)) {
          const sheet = await readGmTabletopParticipantSheet(db, transaction, table, actor.uid, id);
          if (sheet) participantIds.push(id);
        }
        return { participantIds };
      }
      const currentActor = await assertEligibleTabletopAccount(db, transaction, actor.uid);
      if (!canManageEncounter(table, actor.uid, currentActor.administrator))
        throw new TabletopError(403, "Somente um mestre pode gerenciar participantes e consultar outras fichas.");

      if (input.action === "piece-catalog")
        return listTabletopSheetCatalog(db, transaction, table.id, currentActor, input);

      if (input.action === "directory" || input.action === "invite-directory")
        return listEligibleAccounts(db, transaction, input, new Set([table.adminId, ...table.participantUserIds]));

      const resolveEmail = async (email: string) => {
        try { return (await getAdminAuth().getUserByEmail(email)).uid; }
        catch (cause) {
          if ((cause as { code?: string }).code === "auth/user-not-found")
            throw new TabletopError(404, "Conta não encontrada. Confira o e-mail informado.");
          throw cause;
        }
      };
      if (input.action !== "find" && !("userId" in input))
        throw new TabletopError(400, "Consulta inválida.");
      const uid = input.action === "find" ? await resolveEmail(input.email) : input.userId;
      const target = uid === actor.uid ? currentActor : await assertEligibleTabletopAccount(db, transaction, uid);
      const { userId, displayName, identifier } = target;
      const account = { userId, displayName, identifier };
      if (input.action === "find")
        return { account: { ...account, member: uid === table.adminId || table.participantUserIds.includes(uid) } };
      if (input.action === "add") {
        assertTabletopPlayerInvitation(target);
        const updated = inviteToTabletop(table, uid);
        const added = updated !== table;
        if (added) {
          const audit = await prepareCombatAudit(transaction, ref, table, snapshot.data()!, actor,
            "invite-account", request, {}, (status, message) => new TabletopError(status, message));
          const patch = { participantUserIds: updated.participantUserIds,
            verifiedPlayerMemberIds: [...provenTabletopPlayerIds(snapshot.data()!), uid],
            version: updated.version, updatedAt: updated.updatedAt };
          audit.record(patch);
          transaction.update(ref, patch);
        }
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
    }, input.action === "piece-catalog" || input.action === "gm-sheet-perspective" ? { readOnly: true } : undefined);
    return NextResponse.json(result, { headers });
  } catch (error) {
    if (error instanceof TabletopError) return NextResponse.json({ message: error.message }, { status: error.status, headers });
    console.error("[Tabletop accounts] request failed", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ message: "Não foi possível consultar ou atualizar esta conta." }, { status: 500, headers });
  }
}
