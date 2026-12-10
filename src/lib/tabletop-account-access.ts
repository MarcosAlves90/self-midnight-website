import { createHash } from "node:crypto";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { getAdminAuth } from "@/lib/firebaseAdmin";
import { ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION, AccountErasureWriteLocked, assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { TabletopError } from "@/services/repository/tabletop-roster";

export function isTabletopAccountDocumentId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 128 &&
    value.trim() === value && value !== "." && value !== ".." && !value.includes("/") &&
    !Array.from(value).some((character) => character.charCodeAt(0) < 32);
}

export async function assertEligibleTabletopAccount(db: Firestore, transaction: Transaction, uid: string) {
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
  const auth = await getAdminAuth().getUser(uid).catch((error: { code?: string }) => {
    if (error.code === "auth/user-not-found") throw missing();
    throw error;
  });
  if (auth.disabled) throw unavailable();
  const identifier = createHash("sha256").update(uid).digest("hex").slice(0, 10).toUpperCase();
  const profileName = profile.data()?.displayName;
  const name = typeof profileName === "string" ? profileName.trim() : auth.displayName?.trim();
  return { userId: uid, displayName: name?.slice(0, 80) || "Conta do MidNight", identifier, administrator: auth.customClaims?.admin === true };
}

export function isEligibleOwnedTabletopSheet(data: Record<string, unknown> | undefined, uid: string) {
  return data?.userId === uid && data.adminHidden !== true;
}

export async function readTabletopOwnedSheet(db: Firestore, transaction: Transaction, uid: string, characterId: string) {
  if (!isTabletopAccountDocumentId(uid) || !isTabletopAccountDocumentId(characterId))
    throw new TabletopError(400, "Ficha inválida.");
  const sheet = await transaction.get(db.collection("users").doc(uid).collection("characters").doc(characterId));
  if (!isEligibleOwnedTabletopSheet(sheet.data(), uid)) throw new TabletopError(404, "Ficha não encontrada ou indisponível.");
  return sheet;
}
