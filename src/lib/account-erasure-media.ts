import { randomUUID } from "node:crypto";

export const OWNED_MEDIA_PREFIX = "midnight-blue/account-media/";
export const OWNED_MEDIA_COLLECTION = "privateAccountMedia";
export const ACCOUNT_ERASURE_LOCKS_COLLECTION = "privateAccountErasureLocks";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export type AccountMediaScope = "avatar" | "character" | "inventory-item" | "shared-power";

export type AccountMediaReservation = {
  assetKey: string;
  publicId: string;
  scope: AccountMediaScope;
};

export function reserveAccountMedia(scope: AccountMediaScope): AccountMediaReservation {
  const assetKey = randomUUID();
  return { assetKey, publicId: OWNED_MEDIA_PREFIX + assetKey, scope };
}

export function getAccountMediaKey(publicId: unknown): string | undefined {
  if (typeof publicId !== "string" || !publicId.startsWith(OWNED_MEDIA_PREFIX)) return;
  const key = publicId.slice(OWNED_MEDIA_PREFIX.length);
  return uuid.test(key) ? key : undefined;
}

/** Use only on a record read from the trusted, server-writable ownership ledger. */
export function matchOwnedAccountMedia(
  publicId: string,
  record: unknown,
): AccountMediaScope | undefined {
  const assetKey = getAccountMediaKey(publicId);
  if (!assetKey || !record || typeof record !== "object") return;
  const row = record as Record<string, unknown>;
  if (row.assetKey !== assetKey || row.publicId !== publicId) return;
  switch (row.scope) {
    case "avatar":
    case "character":
    case "inventory-item":
    case "shared-power":
      return row.scope;
    default:
      return;
  }
}
