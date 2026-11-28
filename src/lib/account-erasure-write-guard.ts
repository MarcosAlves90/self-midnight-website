import { randomUUID } from "node:crypto";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { ACCOUNT_ERASURE_LOCKS_COLLECTION } from "./account-erasure-media";

export const ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION = "privateAccountPrivilegeMutations";

export function isAccountErasureEnabled(): boolean {
  return process.env.MIDNIGHT_ACCOUNT_ERASURE_ENABLED === "true";
}

export function accountErasureWorkerSecret(): string | undefined {
  const secret = process.env.MIDNIGHT_ACCOUNT_ERASURE_WORKER_SECRET;
  return secret && Buffer.byteLength(secret) >= 32
    ? secret
    : undefined;
}

/** Operational switch only blocks new requests; it does not release durable locks. */
export function canAcceptAccountErasure(): boolean {
  return isAccountErasureEnabled() && accountErasureWorkerSecret() !== undefined;
}

export class AccountErasureWriteLocked extends Error {
  constructor() {
    super("A conta está em processo de exclusão.");
  }
}

/** Reads before every related mutation, using the same transaction when available. */
export async function assertAccountNotUnderErasure(
  db: Pick<Firestore, "collection">,
  uid: string,
  transaction?: Pick<Transaction, "get">,
): Promise<void> {
  if (!uid || uid.includes("/") || uid === "." || uid === "..") {
    throw new AccountErasureWriteLocked();
  }
  const lock = db.collection(ACCOUNT_ERASURE_LOCKS_COLLECTION).doc(uid);
  const snapshot = await (transaction ? transaction.get(lock) : lock.get());
  if (snapshot.exists) throw new AccountErasureWriteLocked();
}

export async function assertAccountsNotUnderErasure(
  db: Pick<Firestore, "collection">,
  users: readonly string[],
  transaction?: Pick<Transaction, "get">,
): Promise<void> {
  await Promise.all([...new Set(users)].map((uid) =>
    assertAccountNotUnderErasure(db, uid, transaction)));
}

/**
 * An Auth privilege change is outside Firestore's transaction. Keep an
 * exclusive private marker until the provider operation settles so acceptance
 * cannot race promotion, freezing, or administrative deletion.
 */
export async function withAccountAdministrativeFence<T>(
  db: Pick<Firestore, "collection" | "runTransaction">,
  uid: string,
  operation: () => Promise<T>,
): Promise<T> {
  const claim = db.collection(ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION).doc(uid);
  const token = randomUUID();
  await db.runTransaction(async (tx) => {
    await assertAccountNotUnderErasure(db, uid, tx);
    if ((await tx.get(claim)).exists) throw new AccountErasureWriteLocked();
    tx.create(claim, { token, createdAt: new Date() });
  });
  try {
    return await operation();
  } finally {
    await db.runTransaction(async (tx) => {
      const snapshot = await tx.get(claim);
      if (snapshot.data()?.token === token) tx.delete(claim);
    });
  }
}
