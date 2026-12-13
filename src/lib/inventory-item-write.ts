import type { Firestore } from "firebase-admin/firestore";
import type { CharacterAsset } from "@/modules/character-assets";
import { getAffectedDevices } from "@/modules/character-assets/domain/preserve-device-links";
import { planCanonicalAssetEdit } from "@/modules/character-assets/domain/plan-canonical-asset-edit";
import type { Power } from "@/modules/powers/domain/types";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import {
  canonicalInventoryFingerprint,
  canonicalInventoryReceiptKey,
  parseCanonicalInventoryIntent,
  readCanonicalInventoryReceipts,
  type CanonicalInventoryIntent,
} from "./canonical-inventory-intent";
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
  removeImage?: true;
  canonical?: CanonicalInventoryIntent;
};
type Actor = { uid: string; admin: boolean };
type InventoryReceipt = {
  newVersion: number;
  inventoryItemMedia: InventoryItemMediaMap;
  committedVersion?: number;
  replayed?: true;
};
type Database = Pick<Firestore, "collection" | "runTransaction">;

export class InventoryWriteError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: "cover-conflict" | "canonical-conflict",
    readonly diagnosis?: string,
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
  const { itemId, item, managedUploadId, keepManaged, removeImage, canonical: rawIntent } = value as Record<
    string,
    unknown
  >;
  if (
    !isInventoryKey(itemId) ||
    (keepManaged !== undefined && typeof keepManaged !== "boolean") ||
    (removeImage !== undefined && (removeImage !== true || keepManaged || managedUploadId !== undefined || item === null)) ||
    (managedUploadId !== undefined &&
      (!isInventoryOwnedMediaId(managedUploadId) || keepManaged))
  )
    throw new InventoryWriteError(
      400,
      "Identificador do item ou da imagem inválido.",
    );
  const canonical = rawIntent === undefined ? undefined : parseCanonicalInventoryIntent(rawIntent);
  if (rawIntent !== undefined && (!canonical || item === null))
    throw new InventoryWriteError(400, "Solicitação canônica inválida.");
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
    if (removeImage || managedUploadId || !externalInventoryImageUrl(data.imageUrl)) {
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
    ...(removeImage === true ? { removeImage: true } : {}),
    ...(canonical ? { canonical } : {}),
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

function restorePowerMedia(next: Power, before: Power): Power {
  return {
    ...next,
    ...(before.image ? { image: before.image } : {}),
    ...(before.notes !== undefined ? { notes: before.notes } : {}),
    ...(before.primaryArrangementName !== undefined ? { primaryArrangementName: before.primaryArrangementName } : {}),
    ...(before.primaryArrangementDescriptors !== undefined ? { primaryArrangementDescriptors: before.primaryArrangementDescriptors } : {}),
    ...(before.effectDescriptors !== undefined ? { effectDescriptors: before.effectDescriptors } : {}),
    ...(next.alternatives ? { alternatives: next.alternatives.map((entry) => {
      const previous = before.alternatives?.find(({ id }) => id === entry.id);
      return previous ? restorePowerMedia(entry, previous) : entry;
    }) } : {}),
  };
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
    const canonical = mutation.canonical;
    if (canonical && (canonical.powerChange || sheet.adminHidden === true) && actor.uid !== userId)
      throw new InventoryWriteError(404, "Ficha indisponível.");
    const receipts = canonical ? readCanonicalInventoryReceipts(sheet.canonicalAssetReceipts) : [];
    const receiptKey = canonical ? canonicalInventoryReceiptKey(actor.uid, canonical.operationId) : undefined;
    const fingerprint = canonical ? canonicalInventoryFingerprint(baseVersion, mutation) : undefined;
    const previous = receipts.find(({ key }) => key === receiptKey);
    if (previous) {
      if (previous.fingerprint !== fingerprint || version < previous.committedVersion)
        throw new InventoryWriteError(409, "Identificador de operação já utilizado.", "canonical-conflict", "idempotency-conflict");
      return {
        newVersion: version,
        committedVersion: previous.committedVersion,
        replayed: true,
        inventoryItemMedia: readInventoryItemMedia(inventorySnapshot.data()?.photos),
      };
    }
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
    let next = mutation.item
      ? index < 0
        ? [...assets, mutation.item]
        : assets.map((row, i) => (i === index ? mutation.item! : row))
      : assets.filter((row) => row.id !== mutation.itemId);
    const availablePowers = new Set<string>(
      Array.isArray(sheet.powers)
        ? sheet.powers.map((row: { id: string }) => row?.id).filter(Boolean)
        : [],
    );
    let revisedPowers: Power[] | undefined;
    if (canonical && mutation.item) {
      const current = mapFirestoreToCharacter(characterId, sheet);
      const changes = canonical.powerChange;
      const oldPower = changes?.type === "replace"
        ? current.powers.find((power) => power.id === changes.power.id) : undefined;
      // The constrained wire editor cannot write the stored media or annotation
      // metadata, and cannot drop it from a retained root or alternate.
      const powerChange = changes && oldPower
        ? { ...changes, power: restorePowerMedia(changes.power, oldPower) }
        : changes;
      const savedImage = index < 0 ? undefined : assets[index].imageUrl;
      const preserveExistingImage = !mutation.removeImage && !mutation.item.imageUrl && !mutation.managedUploadId;
      const proposed = preserveExistingImage && savedImage
        ? { ...mutation.item, imageUrl: savedImage } : mutation.item;
      const proposal = planCanonicalAssetEdit({
        powerLevel: current.status.powerLevel,
        extraPoints: current.status.extraPoints,
        awardedPowerPoints: current.awardedPowerPoints,
        constructProfile: current.constructProfile,
        attributes: current.attributes,
        defenses: current.defenses ?? { aparar: 0, esquiva: 0, fortitude: 0, resistencia: 0, vontade: 0 },
        advantages: current.advantages,
        skills: current.skills,
        powers: current.powers,
        assets,
      }, proposed, canonical.quote, powerChange);
      if (proposal.status !== "ready") {
        const conflict = proposal.reason === "price-mismatch" || proposal.reason === "power-conflict";
        throw new InventoryWriteError(conflict ? 409 : 422,
          "Não foi possível confirmar o custo ou as regras do item.", "canonical-conflict", proposal.reason);
      }
      next = proposal.assets;
      revisedPowers = powerChange ? proposal.powers : undefined;
    } else if (mutation.item) {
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
    const storedPowers = Array.isArray(sheet.powers) ? sheet.powers as Power[] : [];
    const affected = getAffectedDevices({ assets, powers: storedPowers },
      { assets: next, powers: revisedPowers ?? storedPowers });
    if (affected.length)
      throw new InventoryWriteError(409, "Revise os vínculos dos dispositivos no Inventário.",
        "canonical-conflict", "device-link-conflict");
    const attachments = readInventoryItemMedia(
      inventorySnapshot.data()?.photos,
    );
    const binding = { userId, characterId, itemId: mutation.itemId };
    const displaced = attachments[mutation.itemId]?.publicId;
    const preserveManaged = mutation.keepManaged ||
      (canonical && !mutation.removeImage && !mutation.managedUploadId && !mutation.item?.imageUrl);
    const incoming = preserveManaged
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
    if (!Number.isSafeInteger(newVersion))
      throw new InventoryWriteError(409, "Versão da ficha indisponível.");
    tx.update(character, {
      assets: next,
      ...(revisedPowers ? { powers: revisedPowers } : {}),
      ...(receiptKey && fingerprint ? { canonicalAssetReceipts: [
        ...receipts.slice(-31), { key: receiptKey, fingerprint, committedVersion: newVersion },
      ] } : {}),
      version: newVersion,
      updatedAt: new Date(now),
    });
    if (Object.keys(attachments).length > 0)
      tx.set(inventory, { photos: attachments });
    else if (inventorySnapshot.exists) tx.delete(inventory);
    return { newVersion, inventoryItemMedia: attachments, ...(canonical ? { committedVersion: newVersion } : {}) };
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
