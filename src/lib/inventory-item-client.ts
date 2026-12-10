import type { InventoryItemMutation } from "@/lib/inventory-item-write";
import { getClientAuth } from "@/lib/firebase-auth";
import { readInventoryItemMedia } from "@/lib/inventory-media-reference";

async function inventoryRequest(
  characterId: string,
  query: string,
  body?: unknown,
) {
  const auth = getClientAuth();
  const user = auth.currentUser;
  if (!user) throw new Error("Entre na sua conta para alterar itens.");
  const token = await user.getIdToken();
  if (auth.currentUser?.uid !== user.uid)
    throw new Error("A conta ativa mudou. Tente novamente.");
  const response = await fetch(
    "/api/inventory/" + encodeURIComponent(characterId) + query,
    {
      method: body === undefined ? "GET" : "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
  );
  const data:
    | { error?: unknown; newVersion?: number; inventoryItemMedia?: unknown }
    | undefined = await response.json().catch(() => undefined);
  if (
    !response.ok ||
    typeof data?.newVersion !== "number" ||
    !Number.isSafeInteger(data.newVersion)
  ) {
    throw new Error(
      typeof data?.error === "string"
        ? data.error
        : "Não foi possível salvar o item.",
    );
  }
  return {
    newVersion: data.newVersion,
    inventoryItemMedia: readInventoryItemMedia(data.inventoryItemMedia),
  };
}

export function readInventoryItemImages(ownerId: string, characterId: string) {
  return inventoryRequest(
    characterId,
    "?ownerId=" + encodeURIComponent(ownerId),
  );
}

export function requestInventoryItemWrite(
  ownerId: string,
  characterId: string,
  baseVersion: number,
  mutation: InventoryItemMutation,
) {
  return inventoryRequest(characterId, "", { ownerId, baseVersion, mutation });
}
