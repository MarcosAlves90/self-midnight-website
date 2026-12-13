import type { Firestore } from "firebase-admin/firestore";
import type { CharacterAsset } from "@/modules/character-assets";
import type { CampaignVehicleFundingRecord } from "@/modules/campaigns";
import { getCharacterAssetValidationViolations } from "@/modules/character-assets/domain/asset-budget";
import {
  ACCOUNT_ERASURE_LOCKS_COLLECTION,
  getAccountMediaKey,
  matchOwnedAccountMedia,
  OWNED_MEDIA_COLLECTION,
} from "./account-erasure-media";
import { ATTACHED_INVENTORY_RECHECK_MS } from "./account-erasure-media-store";
import {
  externalInventoryImageUrl,
  isInventoryKey,
  isInventoryOwnedMediaId,
  ownedInventoryImageUrl,
  readInventoryItemMedia,
  readInventoryMediaBinding,
  sameInventoryMediaBinding,
  type InventoryItemMediaMap,
} from "./inventory-media-reference";

export type InventoryItemMutation = {
  itemId: string;
  item: CharacterAsset | null;
  managedUploadId?: string;
  keepManaged?: boolean;
};
type Actor = { uid: string; admin: boolean };
type InventoryReceipt = {
  newVersion: number;
  inventoryItemMedia: InventoryItemMediaMap;
};
type Database = Pick<Firestore, "collection" | "runTransaction">;

export class InventoryWriteError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: "cover-conflict",
  ) {
    super(message);
  }
}

const writableKeys = new Set([
  "id",
  "kind",
  "name",
  "notes",
  "pointCost",
  "descriptors",
  "imageUrl",
  "profile",
  "deviceRemovability",
  "deviceIndestructible",
  "linkedPowerIds",
  "alternateVehicle",
]);

export function parseInventoryMutation(value: unknown): InventoryItemMutation {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new InventoryWriteError(400, "Item inválido.");
  const { itemId, item, managedUploadId, keepManaged } = value as Record<
    string,
    unknown
  >;
  if (
    !isInventoryKey(itemId) ||
    (keepManaged !== undefined && typeof keepManaged !== "boolean") ||
    (managedUploadId !== undefined &&
      (!isInventoryOwnedMediaId(managedUploadId) || keepManaged))
  )
    throw new InventoryWriteError(
      400,
      "Identificador do item ou da imagem inválido.",
    );
  if (item === null && managedUploadId === undefined && !keepManaged)
    return { itemId, item };
  if (
    !item ||
    typeof item !== "object" ||
    Array.isArray(item) ||
    (item as Record<string, unknown>).id !== itemId ||
    Object.keys(item).some((key) => !writableKeys.has(key))
  )
    throw new InventoryWriteError(400, "Dados do item inválidos.");
  const data = item as unknown as CharacterAsset;
  if (data.imageUrl !== undefined) {
    if (managedUploadId || !externalInventoryImageUrl(data.imageUrl)) {
      throw new InventoryWriteError(
        400,
        "Use um link HTTPS externo ou envie a imagem diretamente.",
      );
    }
    data.imageUrl = externalInventoryImageUrl(data.imageUrl);
  }
  return {
    itemId,
    item: data,
    ...(typeof managedUploadId === "string" ? { managedUploadId } : {}),
    ...(keepManaged === true ? { keepManaged } : {}),
  };
}

function protectedItem(
  assets: readonly CharacterAsset[],
  funding: unknown,
  itemId: string,
) {
  // These rows are synthesized when reading a contributor sheet; never let
  // a regular inventory write create an item in that reserved namespace.
  if (itemId.startsWith("campaign-contribution:")) return true;
  if (
    Array.isArray(funding) &&
    (funding as CampaignVehicleFundingRecord[]).some(
      (entry) =>
        entry?.role === "owner" &&
        (entry.vehicleAssetId === itemId ||
          (Array.isArray(entry.groupAssetIds) &&
            entry.groupAssetIds.includes(itemId))),
    )
  )
    return true;
  // Keep protecting legacy rows that persisted their projection.
  return assets.some(
    (row) =>
      (row.id === itemId && row.campaignVehicleContribution) ||
      row.campaignVehicleCostShare?.groupAssetIds.includes(itemId),
  );
}

export async function writeInventoryItem(
  db: Database,
  actor: Actor,
  userId: string,
  characterId: string,
  baseVersion: number,
  mutation: InventoryItemMutation,
  now = Date.now(),
): Promise<InventoryReceipt> {
  if (
    !isInventoryKey(userId) ||
    !isInventoryKey(characterId) ||
    !Number.isSafeInteger(baseVersion) ||
    baseVersion < 0
  )
    throw new InventoryWriteError(400, "Ficha ou versão inválida.");
  if (actor.uid !== userId && !actor.admin)
    throw new InventoryWriteError(404, "Ficha indisponível.");

  const owner = db.collection("users").doc(userId);
  const character = owner.collection("characters").doc(characterId);
  const inventory = owner.collection("inventoryItemMedia").doc(characterId);
  const locks = db.collection(ACCOUNT_ERASURE_LOCKS_COLLECTION);
  const ledger = db.collection(OWNED_MEDIA_COLLECTION);
  return db.runTransaction(async (tx) => {
    const [snapshot, inventorySnapshot, ownerLock, actorLock] =
      await Promise.all([
        tx.get(character),
        tx.get(inventory),
        tx.get(locks.doc(userId)),
        tx.get(locks.doc(actor.uid)),
      ]);
    if (ownerLock.exists || actorLock.exists)
      throw new InventoryWriteError(
        409,
        "Alterações na conta estão bloqueadas.",
      );
    const sheet = snapshot.data();
    if (!sheet || sheet.userId !== userId)
      throw new InventoryWriteError(404, "Ficha indisponível.");
    const version = Number(sheet.version ?? 0);
    if (version !== baseVersion)
      throw new InventoryWriteError(
        409,
        "A ficha foi atualizada em outro lugar. Revise o item e tente novamente.",
      );

    const assets: CharacterAsset[] = Array.isArray(sheet.assets)
      ? sheet.assets
      : [];
    if (protectedItem(assets, sheet.campaignVehicleFunding, mutation.itemId))
      throw new InventoryWriteError(
        403,
        "Este item é gerenciado pelo rateio de uma campanha.",
      );
    if (
      !mutation.item &&
      assets.some(
        (row) => row.alternateVehicle?.baseVehicleAssetId === mutation.itemId,
      )
    )
      throw new InventoryWriteError(
        409,
        "Remova primeiro os veículos alternativos vinculados.",
      );
    const index = assets.findIndex((row) => row.id === mutation.itemId);
    const next = mutation.item
      ? index < 0
        ? [...assets, mutation.item]
        : assets.map((row, i) => (i === index ? mutation.item! : row))
      : assets.filter((row) => row.id !== mutation.itemId);
    const availablePowers = new Set<string>(
      Array.isArray(sheet.powers)
        ? sheet.powers.map((row: { id: string }) => row?.id).filter(Boolean)
        : [],
    );
    if (mutation.item) {
      // Do not strand existing valid edits on an unrelated legacy item.
      const path = "assets[" + (index < 0 ? assets.length : index) + "]";
      if (
        getCharacterAssetValidationViolations(next, availablePowers).some(
          (issue) => issue.path === path || issue.path.startsWith(path + "."),
        )
      ) {
        throw new InventoryWriteError(
          400,
          "O item não atende às regras do inventário.",
        );
      }
    }
    const attachments = readInventoryItemMedia(
      inventorySnapshot.data()?.photos,
    );
    const binding = { userId, characterId, itemId: mutation.itemId };
    const displaced = attachments[mutation.itemId]?.publicId;
    const incoming = mutation.keepManaged
      ? displaced
      : mutation.managedUploadId;
    if (incoming && incoming !== displaced && actor.uid !== userId)
      throw new InventoryWriteError(
        409,
        "Somente o dono da ficha pode vincular um arquivo novo. Mantenha a imagem atual ou use um link HTTPS.",
        "cover-conflict",
      );
    if (incoming && mutation.item?.imageUrl)
      throw new InventoryWriteError(400, "Escolha um único tipo de imagem.");
    const incomingKey = getAccountMediaKey(incoming);
    const displacedKey =
      incoming !== displaced ? getAccountMediaKey(displaced) : undefined;
    const incomingRef = incomingKey ? ledger.doc(incomingKey) : undefined;
    const displacedRef = displacedKey ? ledger.doc(displacedKey) : undefined;
    const [incomingSnapshot, displacedSnapshot] = await Promise.all([
      incomingRef ? tx.get(incomingRef) : undefined,
      displacedRef ? tx.get(displacedRef) : undefined,
    ]);
    if (incoming && mutation.item) {
      const record = incomingSnapshot?.data();
      const currentBinding = readInventoryMediaBinding(
        record?.inventoryBinding,
      );
      const imageUrl = ownedInventoryImageUrl(record?.inventoryUrl, incoming);
      if (
        !record ||
        !incomingRef ||
        record.uid !== userId ||
        record.inventoryProtocol !== 1 ||
        record.state !== "ready" ||
        record.inventoryDetached === true ||
        !imageUrl ||
        matchOwnedAccountMedia(incoming, record) !== "inventory-item" ||
        (record.inventoryBinding !== undefined &&
          (!sameInventoryMediaBinding(currentBinding, binding) ||
            displaced !== incoming))
      ) {
        throw new InventoryWriteError(
          409,
          "Não foi possível vincular a imagem. Selecione o arquivo novamente ou mantenha a imagem atual.",
          "cover-conflict",
        );
      }
      if (incoming !== displaced) {
        tx.update(incomingRef, {
          inventoryBinding: binding,
          inventoryCleanupAfter: new Date(now + ATTACHED_INVENTORY_RECHECK_MS),
        });
      }
      attachments[mutation.itemId] = { imageUrl, publicId: incoming };
    } else {
      delete attachments[mutation.itemId];
    }
    const oldRecord = displacedSnapshot?.data();
    if (
      displaced &&
      displacedRef &&
      oldRecord?.uid === userId &&
      oldRecord.inventoryProtocol === 1 &&
      matchOwnedAccountMedia(displaced, oldRecord) === "inventory-item" &&
      sameInventoryMediaBinding(
        readInventoryMediaBinding(oldRecord.inventoryBinding),
        binding,
      )
    ) {
      // Queue detachment in the same commit as the character update. A lost
      // browser response or cleanup request cannot lose this durable intent.
      tx.update(displacedRef, {
        inventoryDetached: true,
        inventoryCleanupAfter: new Date(now),
      });
    }
    const newVersion = version + 1;
    tx.update(character, {
      assets: next,
      version: newVersion,
      updatedAt: new Date(now),
    });
    if (Object.keys(attachments).length > 0)
      tx.set(inventory, { photos: attachments });
    else if (inventorySnapshot.exists) tx.delete(inventory);
    return { newVersion, inventoryItemMedia: attachments };
  });
}

export async function readInventoryMedia(
  db: Database,
  actor: Actor,
  userId: string,
  characterId: string,
): Promise<InventoryReceipt> {
  if (!isInventoryKey(userId) || !isInventoryKey(characterId))
    throw new InventoryWriteError(400, "Ficha inválida.");
  if (actor.uid !== userId && !actor.admin)
    throw new InventoryWriteError(404, "Ficha indisponível.");
  const owner = db.collection("users").doc(userId);
  return db.runTransaction(async (tx) => {
    const [sheet, inventory] = await Promise.all([
      tx.get(owner.collection("characters").doc(characterId)),
      tx.get(owner.collection("inventoryItemMedia").doc(characterId)),
    ]);
    if (sheet.data()?.userId !== userId)
      throw new InventoryWriteError(404, "Ficha indisponível.");
    return {
      newVersion: Number(sheet.data()?.version ?? 0),
      inventoryItemMedia: readInventoryItemMedia(inventory.data()?.photos),
    };
  });
}
