export const inventoryManagedMediaPrefix = "midnight-blue/account-media/";
const inventoryOwnedId =
  /^midnight-blue\/account-media\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export type InventoryItemMedia = { imageUrl: string; publicId: string };
export type InventoryItemMediaMap = Record<string, InventoryItemMedia>;
export type InventoryMediaBinding = {
  userId: string;
  characterId: string;
  itemId: string;
};

export function isInventoryOwnedMediaId(value: unknown): value is string {
  return typeof value === "string" && inventoryOwnedId.test(value);
}

export function isInventoryKey(value: unknown): value is string {
  return (
    typeof value === "string" && /^[a-z0-9][a-z0-9_.:-]{0,159}$/i.test(value)
  );
}

export function normalizeInventoryHttpsUrl(input: unknown): string | undefined {
  if (typeof input !== "string") return;
  const value = input.trim();
  if (value.length > 2048 || !/^https:\/\//i.test(value)) return;
  try {
    const url = new URL(value);
    if (!url.hostname || url.username || url.password || url.href.length > 2048)
      return;
    return url.href;
  } catch {
    return;
  }
}

export function externalInventoryImageUrl(input: unknown): string | undefined {
  const value = normalizeInventoryHttpsUrl(input);
  if (!value) return;
  try {
    // An account-managed object cannot be attached as a second, portable
    // link, even using Cloudinary transformation paths or encoded slashes.
    if (
      decodeURIComponent(value)
        .toLowerCase()
        .includes(inventoryManagedMediaPrefix)
    )
      return;
    return value;
  } catch {
    return;
  }
}

export function ownedInventoryImageUrl(
  input: unknown,
  publicId: string,
): string | undefined {
  const value = normalizeInventoryHttpsUrl(input);
  if (!value || !isInventoryOwnedMediaId(publicId)) return;
  try {
    const path = decodeURIComponent(new URL(value).pathname);
    const position = path.lastIndexOf("/" + publicId);
    if (position < 0) return;
    const suffix = path.slice(position + publicId.length + 1);
    if (suffix === "" || /^\.[a-z0-9]+$/i.test(suffix)) return value;
  } catch {
    return;
  }
}

export function readInventoryItemMedia(value: unknown): InventoryItemMediaMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, entry]) => {
      if (
        !isInventoryKey(key) ||
        !entry ||
        typeof entry !== "object" ||
        !isInventoryOwnedMediaId(entry.publicId)
      )
        return [];
      const imageUrl = ownedInventoryImageUrl(entry.imageUrl, entry.publicId);
      return imageUrl ? [[key, { imageUrl, publicId: entry.publicId }]] : [];
    }),
  );
}

export function readInventoryMediaBinding(
  value: unknown,
): InventoryMediaBinding | undefined {
  if (!value || typeof value !== "object") return;
  const { userId, characterId, itemId } =
    value as Partial<InventoryMediaBinding>;
  if (
    isInventoryKey(userId) &&
    isInventoryKey(characterId) &&
    isInventoryKey(itemId)
  )
    return { userId, characterId, itemId };
}

export function sameInventoryMediaBinding(
  a: InventoryMediaBinding | undefined,
  b: InventoryMediaBinding,
) {
  return (
    a?.userId === b.userId &&
    a?.characterId === b.characterId &&
    a?.itemId === b.itemId
  );
}
