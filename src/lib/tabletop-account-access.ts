import { privateTableAccountIsBlocked, privateTableAccountRole } from "@/lib/private-table-account-lifecycle";
import { buildFolderVisibility } from "@/lib/folder-visibility";
import { createHash } from "node:crypto";
import type { UserRecord } from "firebase-admin/auth";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { getAdminAuth } from "@/lib/firebaseAdmin";
import { ACCOUNT_ERASURE_LOCKS_COLLECTION } from "@/lib/account-erasure-media";
import { ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION, AccountErasureWriteLocked, assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { TabletopError } from "@/services/repository/tabletop-roster";

export function isTabletopAccountDocumentId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 128 &&
    value.trim() === value && value !== "." && value !== ".." && !value.includes("/") &&
    !Array.from(value).some((character) => character.charCodeAt(0) < 32);
}

export async function assertEligibleTabletopAccount(
  db: Firestore,
  transaction: Transaction,
  uid: string,
  enforcePrivateLifecycle = false,
) {
  if (!isTabletopAccountDocumentId(uid)) throw new TabletopError(400, "Conta inválida.");
  const unavailable = () => new TabletopError(409, "Esta conta está congelada ou indisponível no momento.");
  const missing = () => new TabletopError(404, "Conta não encontrada no MidNight.");
  try { await assertAccountNotUnderErasure(db, uid, transaction); }
  catch (cause) { if (cause instanceof AccountErasureWriteLocked) throw unavailable(); throw cause; }
  const [transition, profile] = await transaction.getAll(
    db.collection(ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION).doc(uid),
    db.collection("users").doc(uid),
  );
  if (transition.exists || profile.data()?.disabled === true) throw unavailable();
  const privateRole = enforcePrivateLifecycle
    ? (await transaction.get(privateTableAccountRole(db, uid))).data()
    : undefined;
  if (privateTableAccountIsBlocked(privateRole)) throw unavailable();
  const auth = await getAdminAuth().getUser(uid).catch((error: { code?: string }) => {
    if (error.code === "auth/user-not-found") throw missing();
    throw error;
  });
  if (auth.disabled || (typeof privateRole?.admin === "boolean" && privateRole.admin !== (auth.customClaims?.admin === true)))
    throw unavailable();
  return formatTabletopAccount(auth, profile.data());
}

function formatTabletopAccount(auth: UserRecord, profile?: Record<string, unknown>) {
  const uid = auth.uid;
  const identifier = createHash("sha256").update(uid).digest("hex").slice(0, 10).toUpperCase();
  const profileName = profile?.displayName;
  const name = typeof profileName === "string" ? profileName.trim() : auth.displayName?.trim();
  return { userId: uid, displayName: name?.slice(0, 80) || "Conta do MidNight", identifier, administrator: auth.customClaims?.admin === true };
}

/** Use Auth list results and one batched Firestore snapshot for the invitation picker. */
export async function projectTabletopInvitableAccounts(
  db: Firestore, transaction: Transaction, users: readonly UserRecord[], members: ReadonlySet<string>,
) {
  const candidates = users.filter(({ uid, customClaims, disabled }) =>
    !disabled && customClaims?.admin !== true && isTabletopAccountDocumentId(uid) && !members.has(uid));
  if (candidates.length === 0) return [];
  const checked = await transaction.getAll(...candidates.flatMap(({ uid }) => [
    db.collection(ACCOUNT_ERASURE_LOCKS_COLLECTION).doc(uid),
    db.collection(ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION).doc(uid),
    db.collection("users").doc(uid),
  ]));
  return candidates.flatMap((auth, index) => {
    const [lock, transition, profile] = checked.slice(index * 3, index * 3 + 3);
    if (lock.exists || transition.exists || profile.data()?.disabled === true) return [];
    return [formatTabletopAccount(auth, profile.data())];
  });
}

export function assertTabletopPlayerInvitation(account: { administrator: boolean }): void {
  if (account.administrator)
    throw new TabletopError(409, "Administradores não precisam ser adicionados como participantes.");
}

export type TabletopFolderVisibilityCache = Map<string, Promise<ReturnType<typeof buildFolderVisibility>>>;

/** Same folder visibility as Gallery, with a transaction-bound snapshot per owner. */
export async function canReadTabletopOwnedSheet(
  db: Firestore, transaction: Transaction, ownerUid: string, actorUid: string,
  data: Record<string, unknown> | undefined,
  visibilityCache: TabletopFolderVisibilityCache = new Map(),
): Promise<boolean> {
  if (data?.userId !== ownerUid) return false;
  if (actorUid === ownerUid) return true;
  if (Boolean(data.adminHidden)) return false;
  const folderId = data.folderId ? String(data.folderId) : undefined;
  if (!folderId) return true;

  let visibility = visibilityCache.get(ownerUid);
  if (!visibility) {
    visibility = transaction.get(db.collection("users").doc(ownerUid).collection("folders"))
      .then(({ docs }) => buildFolderVisibility(docs.map((doc) => {
        const folder = doc.data();
        return {
          id: doc.id,
          parentId: typeof folder.parentId === "string" && folder.parentId.trim() ? folder.parentId : null,
          adminHidden: folder.adminHidden === true,
        };
      })));
    visibilityCache.set(ownerUid, visibility);
  }
  return !(await visibility).isHidden(folderId);
}

export async function readTabletopOwnedSheet(db: Firestore, transaction: Transaction, uid: string, characterId: string, actorUid: string) {
  if (!isTabletopAccountDocumentId(uid) || !isTabletopAccountDocumentId(characterId))
    throw new TabletopError(400, "Ficha inválida.");
  const sheet = await transaction.get(db.collection("users").doc(uid).collection("characters").doc(characterId));
  if (!(await canReadTabletopOwnedSheet(db, transaction, uid, actorUid, sheet.data()))) throw new TabletopError(404, "Ficha não encontrada ou indisponível.");
  return sheet;
}
