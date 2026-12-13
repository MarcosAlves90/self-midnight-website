import type { CanonicalInventoryWireIntent } from "@/lib/canonical-inventory-intent";
import type { EquipmentGroupWrite, InventoryItemMutation } from "@/lib/inventory-item-write";
import { getClientAuth } from "@/lib/firebase-auth";
import { readInventoryItemMedia } from "@/lib/inventory-media-reference";

export type InventoryItemWriteRequest = Omit<InventoryItemMutation, "canonical"> & {
  canonical?: CanonicalInventoryWireIntent;
};

export class InventoryItemRequestError extends Error {
  constructor(
    message: string,
    readonly code?: "cover-conflict" | "canonical-conflict",
    readonly diagnosis?: string,
  ) {
    super(message);
  }
}

async function inventoryRequest(
  characterId: string,
  query: string,
  body?: unknown,
  expectedUid?: string,
) {
  const auth = getClientAuth();
  const user = auth.currentUser;
  if (!user) throw new Error("Entre na sua conta para alterar itens.");
  if (expectedUid !== undefined && user.uid !== expectedUid)
    throw new Error("A conta ativa mudou. Tente novamente.");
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
    | {
        error?: unknown;
        code?: unknown;
        diagnosis?: unknown;
        committedVersion?: number;
        replayed?: unknown;
        newVersion?: number;
        inventoryItemMedia?: unknown;
      }
    | undefined = await response.json().catch(() => undefined);
  if (
    !response.ok ||
    typeof data?.newVersion !== "number" ||
    !Number.isSafeInteger(data.newVersion)
  ) {
    throw new InventoryItemRequestError(
      typeof data?.error === "string"
        ? data.error
        : "Não foi possível salvar o item.",
      data?.code === "cover-conflict" || data?.code === "canonical-conflict"
        ? data.code
        : undefined,
      typeof data?.diagnosis === "string" ? data.diagnosis : undefined,
    );
  }
  return {
    newVersion: data.newVersion,
    inventoryItemMedia: readInventoryItemMedia(data.inventoryItemMedia),
    ...(Number.isSafeInteger(data.committedVersion) ? { committedVersion: data.committedVersion } : {}),
    ...(data.replayed === true ? { replayed: true } : {}),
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
  mutation: InventoryItemWriteRequest,
  expectedUid?: string,
) {
  return inventoryRequest(
    characterId,
    "",
    { ownerId, baseVersion, mutation },
    expectedUid,
  );
}

export function requestEquipmentGroupWrite(
  ownerId: string,
  characterId: string,
  baseVersion: number,
  groupEdit: EquipmentGroupWrite,
  expectedUid?: string,
) {
  return inventoryRequest(characterId, "", { ownerId, baseVersion, groupEdit }, expectedUid);
}
