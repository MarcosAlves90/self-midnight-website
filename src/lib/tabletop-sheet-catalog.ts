import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { FieldPath, type Firestore, type Transaction } from "firebase-admin/firestore";
import { assertEligibleTabletopAccount, canReadTabletopOwnedSheet, isTabletopAccountDocumentId, type TabletopFolderVisibilityCache } from "./tabletop-account-access";
import type { TabletopSheetCatalog } from "./tabletop-account-contract";
import { TabletopError } from "@/services/repository/tabletop-roster";

export const TABLETOP_SHEET_PAGE_SIZE = 24;
const MAX_SCAN_PAGES = 4;

export const foldTabletopSearch = (value: string) =>
  value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim();

function sheetPath(path: string) {
  const [users, uid, characters, id, extra] = path.split("/");
  return users === "users" && characters === "characters" && extra === undefined &&
    isTabletopAccountDocumentId(uid) && isTabletopAccountDocumentId(id) ? { uid, id } : null;
}

function cursorKey() {
  // The Admin credential is already required across instances. A domain-separated
  // derived key makes the cursor opaque even if its last row is a hidden sheet.
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!privateKey) throw new Error("Missing Admin credential for the sheet catalog.");
  return createHash("sha256").update("midnight/tabletop-sheet-cursor/v1\0").update(privateKey).digest();
}

function sealCursor(path: string, scope: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cursorKey(), nonce);
  cipher.setAAD(Buffer.from(scope));
  const ciphertext = Buffer.concat([cipher.update(path, "utf8"), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

function readCursor(cursor: string, scope: string): string {
  const key = cursorKey();
  try {
    const data = Buffer.from(cursor, "base64url");
    if (data.length <= 28 || data.toString("base64url") !== cursor) throw new Error();
    const decipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
    decipher.setAAD(Buffer.from(scope));
    decipher.setAuthTag(data.subarray(12, 28));
    return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    throw new TabletopError(400, "Página de fichas inválida. Atualize a busca.");
  }
}

type EligibleAccount = Awaited<ReturnType<typeof assertEligibleTabletopAccount>>;
type CatalogInput = { query: string; cursor?: string };

function cleanName(raw: unknown) {
  return typeof raw === "string" ? raw.trim().slice(0, 120) : "";
}

function summarize(owner: EligibleAccount, characterId: string, data: Record<string, unknown>) {
  const identity = data.identity && typeof data.identity === "object" ? data.identity as Record<string, unknown> : data;
  const label = cleanName(identity.heroName) || cleanName(identity.hero) || cleanName(identity.name) ||
    cleanName(identity.displayName) || "Ficha sem nome";
  const portrait = typeof identity.profileImage === "string" && identity.profileImage.length <= 2048 &&
    identity.profileImage.startsWith("https://res.cloudinary.com/") ? identity.profileImage : undefined;
  return {
    userId: owner.userId,
    displayName: owner.displayName.includes("@") ? "Conta do MidNight" : owner.displayName,
    identifier: owner.identifier,
    characterId,
    label,
    ...(portrait ? { portrait } : {}),
  };
}

export async function listTabletopSheetCatalog(
  db: Firestore, transaction: Transaction, tableId: string, actor: EligibleAccount, input: CatalogInput,
): Promise<TabletopSheetCatalog> {
  const needle = foldTabletopSearch(input.query);
  const scope = JSON.stringify([tableId, actor.userId, needle]);
  let after = input.cursor ? readCursor(input.cursor, scope) : undefined;
  const accounts = new Map<string, Promise<EligibleAccount | null>>([[actor.userId, Promise.resolve(actor)]]);
  const folders: TabletopFolderVisibilityCache = new Map();
  const resolveOwner = (id: string) => {
    const cached = accounts.get(id);
    if (cached) return cached;
    const result = assertEligibleTabletopAccount(db, transaction, id).catch((error: unknown) => {
      if (error instanceof TabletopError && (error.status === 404 || error.status === 409)) return null;
      throw error;
    });
    accounts.set(id, result);
    return result;
  };
  const source = db.collectionGroup("characters").orderBy(FieldPath.documentId()).select(
    "userId", "adminHidden", "folderId", "identity.heroName", "identity.hero", "identity.name",
    "identity.displayName", "identity.profileImage", "heroName", "hero", "name", "displayName", "profileImage",
  );

  for (let page = 0; page < MAX_SCAN_PAGES; page++) {
    const query = after ? source.startAfter(db.doc(after)) : source;
    const { docs } = await transaction.get(query.limit(TABLETOP_SHEET_PAGE_SIZE + 1));
    const visible = await Promise.all(docs.slice(0, TABLETOP_SHEET_PAGE_SIZE).map(async (doc) => {
      const parsed = sheetPath(doc.ref.path);
      if (!parsed) return null;
      const data = doc.data();
      if (data.userId !== parsed.uid || (actor.userId !== parsed.uid && Boolean(data.adminHidden))) return null;
      const owner = await resolveOwner(parsed.uid);
      if (!owner || !(await canReadTabletopOwnedSheet(db, transaction, parsed.uid, actor.userId, data, folders))) return null;
      const summary = summarize(owner, parsed.id, data);
      return !needle || [summary.displayName, summary.label].some((label) => foldTabletopSearch(label).includes(needle))
        ? summary : null;
    }));
    const sheets = visible.filter((row) => row !== null);
    after = docs.length > TABLETOP_SHEET_PAGE_SIZE ? docs[TABLETOP_SHEET_PAGE_SIZE - 1].ref.path : undefined;
    if (sheets.length || !after) return { sheets, ...(after ? { nextCursor: sealCursor(after, scope) } : {}) };
  }
  return { sheets: [], ...(after ? { nextCursor: sealCursor(after, scope) } : {}) };
}
