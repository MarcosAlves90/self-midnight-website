import type { DocumentReference } from "firebase-admin/firestore";
import { canonicalInventoryFingerprint, canonicalInventoryReceiptKey } from "@/lib/canonical-inventory-intent";
import { parseCanonicalPowerSelection, selectInventoryPower } from "@/lib/canonical-power-selection";
import { isInventoryKey } from "@/lib/inventory-media-reference";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import {
  isPrivateEffectRecord,
  isPrivateEffectRevision,
  readPrivateItemEffectSnapshot,
  type PrivateEffectCoordinates,
  type PrivateEffectReadStorage,
} from "@/lib/private-item-effect-reader";
import { diagnoseAssetPricing, previewExplicitlyOwnedDeviceQuote } from "@/modules/character-assets/domain/canonical-asset-pricing";
import { planCanonicalAssetEdit } from "@/modules/character-assets/domain/plan-canonical-asset-edit";
import type { CharacterAsset } from "@/modules/character-assets/domain/types";
import { calculatePowerPointBreakdown } from "@/modules/character-build/domain/economy";
import { CHARACTER_DEFENSE_IDS } from "@/modules/character-defense/domain/types";

type Storage = Readonly<{
  db: PrivateEffectReadStorage["db"];
  paths(ownerId: string, sheetId: string): ReturnType<PrivateEffectReadStorage["paths"]> & {
    accountLock: DocumentReference;
  };
  // Explicitly approved fixture field; never chosen by the request.
  fixtureGenerationField: `fixture${string}`;
}>;
type PurchaseRequest = Readonly<{
  // The authenticated actor and sheet are supplied by trusted callers, not resolved by this prototype.
  actorId: string;
  ownerId: string;
  sheetId: string;
  operationId: string;
  expected: PrivateEffectCoordinates;
  quotedPoints: number;
  selection: unknown;
}>;

type Receipt = Readonly<{
  operationKey: string;
  fingerprint: string;
  coordinates: PrivateEffectCoordinates;
  itemId: string;
  points: number;
  remainingPpAtCommit: number;
}>;
type Result =
  | { status: "disabled" | "unavailable" | "invalid" | "unsupported" | "stale" | "replay-conflict" | "rejected" }
  | { status: "committed" | "replayed"; itemId: string; points: number; remainingPpAtCommit: number;
    committed: PrivateEffectCoordinates; current: PrivateEffectCoordinates };

function coordinates(value: unknown): value is PrivateEffectCoordinates {
  return isPrivateEffectRecord(value) && isPrivateEffectRevision(value.sheetRevision) &&
    isPrivateEffectRevision(value.itemGeneration);
}

function readReceipt(value: unknown): Receipt | undefined {
  if (!isPrivateEffectRecord(value) || typeof value.operationKey !== "string" ||
      typeof value.fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(value.fingerprint) ||
      !/^[a-f0-9]{64}$/.test(value.operationKey) || !coordinates(value.coordinates) ||
      !isInventoryKey(value.itemId) || !isPrivateEffectRevision(value.points) || value.points === 0 ||
      !isPrivateEffectRevision(value.remainingPpAtCommit)) return;
  return {
    operationKey: value.operationKey, fingerprint: value.fingerprint, coordinates: value.coordinates,
    itemId: value.itemId, points: value.points, remainingPpAtCommit: value.remainingPpAtCommit,
  };
}

/** Detached first-purchase fixture. No route, migration, production refs, or fallback to personal powers. */
export function createPrivateDevicePurchase(config?: Readonly<{ enabled?: boolean; storage: Storage }>) {
  const storage = config?.enabled === true ? config.storage : undefined;
  const generationField = storage?.fixtureGenerationField;
  return async (request: PurchaseRequest): Promise<Result> => {
    if (!storage) return { status: "disabled" };
    if (!generationField || !/^fixture[A-Z][A-Za-z0-9]*$/.test(generationField)) return { status: "unsupported" };
    const { actorId, ownerId, sheetId, expected, operationId, quotedPoints } = request;
    if (actorId !== ownerId || !isInventoryKey(ownerId) || !isInventoryKey(sheetId))
      return { status: "unavailable" };
    if (!isInventoryKey(operationId) || !coordinates(expected) ||
        !isPrivateEffectRevision(quotedPoints) || quotedPoints === 0) return { status: "invalid" };

    try {
      const candidate = parseCanonicalPowerSelection(request.selection);
      if (!candidate) return { status: "invalid" };
      if (candidate.alternatives?.length) return { status: "unsupported" };
      const operationKey = canonicalInventoryReceiptKey(actorId, operationId);
      const stableKey = canonicalInventoryReceiptKey(sheetId, operationKey);
      const itemId = "device-" + stableKey;
      const power = { ...candidate, id: "effect-" + stableKey };
      const selection = selectInventoryPower(power);
      if (!selection) return { status: "unsupported" };
      const fingerprintSelection = (value: typeof selection) => canonicalInventoryFingerprint(expected.sheetRevision,
        ["private-device-v1", ownerId, sheetId, expected.itemGeneration, quotedPoints, value]);
      const fingerprint = fingerprintSelection(selection);
      const refs = storage.paths(ownerId, sheetId);

      return await storage.db.runTransaction<Result>(async (tx) => {
        if ((await tx.get(refs.accountLock)).exists) return { status: "unavailable" };
        const result = await readPrivateItemEffectSnapshot(tx, refs, { ownerId, sheetId },
          (sheet) => sheet[generationField]);
        if (result.status !== "ready") return { status: result.status === "unavailable" ? "unavailable" : "unsupported" };

        const { sheet, manifest, items, coordinates: current } = result;
        if (manifest.fixturePurchaseReceipt !== undefined) {
          const receipt = readReceipt(manifest.fixturePurchaseReceipt);
          const savedSelection = items.length === 1 && items[0].itemId === itemId
            ? selectInventoryPower(items[0].effect) : undefined;
          const matchingAsset = Array.isArray(sheet.assets) && sheet.assets.some((asset: unknown) =>
            isPrivateEffectRecord(asset) && asset.id === itemId && asset.pointCost === quotedPoints &&
            asset.linkedPowerIds === undefined);
          if (!receipt || receipt.operationKey !== operationKey || receipt.fingerprint !== fingerprint ||
              receipt.itemId !== itemId || !savedSelection || fingerprintSelection(savedSelection) !== fingerprint ||
              !matchingAsset || receipt.points !== quotedPoints ||
              receipt.coordinates.itemGeneration !== current.itemGeneration ||
              receipt.coordinates.sheetRevision > current.sheetRevision)
            return { status: "replay-conflict" };
          return { status: "replayed", itemId, points: receipt.points, remainingPpAtCommit: receipt.remainingPpAtCommit,
            committed: receipt.coordinates, current };
        }

        if (current.sheetRevision !== expected.sheetRevision || current.itemGeneration !== expected.itemGeneration)
          return { status: "stale" };
        if (items.length || current.itemGeneration !== 0 ||
            !Array.isArray(sheet.assets) || !Array.isArray(sheet.powers) ||
            (sheet.campaignVehicleFunding !== undefined &&
              (!Array.isArray(sheet.campaignVehicleFunding) || sheet.campaignVehicleFunding.length > 0)) ||
            sheet.headquartersAssetWriteLocked === true || sheet.headquartersFundingDeleteLocked === true) return { status: "unsupported" };

        // Require the expense-bearing inputs instead of allowing a partial sheet to be hydrated as free.
        if (!isPrivateEffectRecord(sheet.status) || !isPrivateEffectRevision(sheet.status.powerLevel) ||
            sheet.status.powerLevel === 0 || !Number.isSafeInteger(sheet.status.extraPoints) ||
            (sheet.awardedPowerPoints !== undefined && !isPrivateEffectRevision(sheet.awardedPowerPoints)) ||
            !Array.isArray(sheet.attributes) || !Array.isArray(sheet.skills) || !Array.isArray(sheet.advantages) ||
            !isPrivateEffectRecord(sheet.defenses)) return { status: "unsupported" };
        const rawDefenses = sheet.defenses;
        if (CHARACTER_DEFENSE_IDS.some((id) => !Number.isSafeInteger(rawDefenses[id]))) return { status: "unsupported" };

        const before = mapFirestoreToCharacter(sheetId, { ...sheet });
        if (!before.defenses || before.constructProfile || before.assets?.some((asset) =>
          asset.id === itemId || asset.alternateEquipment || asset.alternateVehicle ||
          asset.campaignVehicleContribution || asset.campaignVehicleCostShare))
          return { status: "unsupported" };

        const legacyLedger = { assets: before.assets ?? [], powers: before.powers };
        // A valid delta does not prove that the prior Device costs are represented
        // in legacy powers. Do not admit a purchase on an ambiguous PP baseline.
        if (legacyLedger.assets.some((asset) => asset.kind === "device" &&
            diagnoseAssetPricing(asset, legacyLedger).status !== "consistent"))
          return { status: "unsupported" };

        const candidateAsset: CharacterAsset = { id: itemId, kind: "device", name: power.name, pointCost: quotedPoints };
        const privateQuote = previewExplicitlyOwnedDeviceQuote(itemId, {
          assets: [...legacyLedger.assets, candidateAsset],
          ownership: {
            sheetId, sameSheetItemIds: new Set([itemId]),
            reservedLegacyDefinitionIds: new Set(before.powers.flatMap((legacy) =>
              [legacy.id, ...(legacy.alternatives ?? []).map(({ id }) => id)])),
            explicitRoots: [{ root: power, owner: { kind: "item", sheetId, itemId } }],
          },
        });
        if (privateQuote.kind !== "priced" || privateQuote.quote.points !== quotedPoints) return { status: "rejected" };

        // Temporary derived input only: reuse the actual PP/NP validator and legacy planner.
        // Never persist its projected link, power list or other assets.
        const budgetState = {
          powerLevel: before.status.powerLevel, extraPoints: before.status.extraPoints,
          awardedPowerPoints: before.awardedPowerPoints, attributes: before.attributes, skills: before.skills,
          advantages: before.advantages, defenses: before.defenses, powers: before.powers, assets: before.assets,
        };
        const plan = planCanonicalAssetEdit(budgetState, { ...candidateAsset, linkedPowerIds: [power.id] },
          { unit: "PP", points: quotedPoints }, { type: "add", power });
        if (plan.status !== "ready" || !isPrivateEffectRevision(plan.budget.remaining) ||
            calculatePowerPointBreakdown(budgetState).remaining - plan.budget.remaining !== quotedPoints)
          return { status: "rejected" };
        const committed = { sheetRevision: current.sheetRevision + 1, itemGeneration: current.itemGeneration + 1 };
        if (!coordinates(committed)) return { status: "unsupported" };
        const { linkedPowerIds: _scratchLink, ...ownedAsset } = plan.asset;
        const receipt: Receipt = {
          operationKey, fingerprint, coordinates: committed, itemId, points: quotedPoints,
          remainingPpAtCommit: plan.budget.remaining,
        };
        tx.create(refs.item(itemId), { ownerId, sheetId, itemId, recordRevision: 1, selection });
        tx.update(refs.sheet, { assets: [...sheet.assets, ownedAsset], version: committed.sheetRevision,
          [generationField]: committed.itemGeneration });
        tx.update(refs.manifest, { entries: [{ itemId, recordRevision: 1 }], generation: committed.itemGeneration,
          fixturePurchaseReceipt: receipt });
        return { status: "committed", itemId, points: quotedPoints, remainingPpAtCommit: receipt.remainingPpAtCommit,
          committed, current: committed };
      });
    } catch {
      return { status: "unavailable" };
    }
  };
}
