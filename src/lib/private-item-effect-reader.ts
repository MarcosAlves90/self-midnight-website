import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";
import { parseCanonicalPowerSelection } from "@/lib/canonical-power-selection";
import { isInventoryKey } from "@/lib/inventory-media-reference";
import { partitionEffectReadViews } from "@/modules/character-assets/domain/effect-ownership-views";
import type { Power } from "@/modules/powers/domain/types";

// Prototype read budget, not a product limit. Do not use it to migrate or trim records.
const MAX_FIXTURE_ITEMS = 32;
export const isPrivateEffectRevision = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
export const isPrivateEffectRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export type PrivateEffectCoordinates = Readonly<{ sheetRevision: number; itemGeneration: number }>;
type ReadRequest = Readonly<{
  // The server caller must supply an already authenticated identity.
  actorId: string;
  ownerId: string;
  sheetId: string;
  expected?: PrivateEffectCoordinates;
}>;
type ReadResult =
  | Readonly<{ status: "disabled" | "unavailable" | "legacy-only" | "stale" | "incoherent" }>
  | Readonly<{
    status: "ready";
    coordinates: PrivateEffectCoordinates;
    items: readonly Readonly<{ itemId: string; effect: Readonly<Power> }>[];
  }>;

export type PrivateEffectReadStorage = Readonly<{
  db: Pick<Firestore, "runTransaction">;
  // Supplied by a trusted server caller; this module defines no physical
  // storage names or persisted marker for the application.
  paths(ownerId: string, sheetId: string): {
    sheet: DocumentReference;
    manifest: DocumentReference;
    item(itemId: string): DocumentReference;
  };
  readSheetGeneration(sheet: Readonly<Record<string, unknown>>): unknown;
}>;

/** Disabled unless explicitly wired by trusted code; no application caller enables this. */
export function createPrivateItemEffectReader(config?: Readonly<{ enabled?: boolean; storage: PrivateEffectReadStorage }>) {
  // A caller-owned configuration object cannot opt a disabled instance in later.
  const storage = config?.enabled === true ? config.storage : undefined;
  return async (request: ReadRequest): Promise<ReadResult> => {
    if (!storage) return { status: "disabled" };
    const { actorId, ownerId, sheetId, expected } = request;
    // Initial reader is owner-only. Do not infer delegated GM/admin or public access.
    if (actorId !== ownerId || !isInventoryKey(ownerId) || !isInventoryKey(sheetId))
      return { status: "unavailable" };
    if (expected !== undefined && (!isPrivateEffectRecord(expected) ||
        !isPrivateEffectRevision(expected.sheetRevision) || !isPrivateEffectRevision(expected.itemGeneration)))
      return { status: "incoherent" };

    const { db, paths, readSheetGeneration } = storage;
    try {
      const refs = paths(ownerId, sheetId);
      return await db.runTransaction<ReadResult>(async (tx) => {
        const result = await readPrivateItemEffectSnapshot(tx, refs, { ownerId, sheetId, expected }, readSheetGeneration);
        return result.status === "ready"
          ? { status: result.status, coordinates: result.coordinates, items: result.items }
          : result;
      }, { readOnly: true });
    } catch {
      // An unavailable or malformed adapter must not fall through to any owned grant.
      return { status: "unavailable" };
    }
  };
}

type SnapshotResult = Exclude<ReadResult, { status: "ready" }> |
  (Extract<ReadResult, { status: "ready" }> & {
    sheet: Readonly<Record<string, unknown>>;
    manifest: Readonly<Record<string, unknown>>;
  });

/** Internal transaction helper. Never use its raw snapshots as a response DTO. */
export async function readPrivateItemEffectSnapshot(
  tx: Pick<Transaction, "get" | "getAll">,
  refs: ReturnType<PrivateEffectReadStorage["paths"]>,
  { ownerId, sheetId, expected }: Omit<ReadRequest, "actorId">,
  readSheetGeneration: PrivateEffectReadStorage["readSheetGeneration"],
): Promise<SnapshotResult> {
  const sheet = (await tx.get(refs.sheet)).data();
  if (!sheet || sheet.userId !== ownerId) return { status: "unavailable" };
  const itemGeneration = readSheetGeneration(sheet);
  if (itemGeneration === undefined) {
    return expected ? { status: "stale" } : { status: "legacy-only" };
  }
  if (!isPrivateEffectRevision(itemGeneration) || !isPrivateEffectRevision(sheet.version) ||
      !Array.isArray(sheet.assets) || !Array.isArray(sheet.powers))
    return { status: "incoherent" };

  const coordinates = { sheetRevision: sheet.version, itemGeneration };
  if (expected && (expected.sheetRevision !== coordinates.sheetRevision ||
      expected.itemGeneration !== coordinates.itemGeneration))
    return { status: "stale" };

  const manifest = (await tx.get(refs.manifest)).data();
  if (!manifest || manifest.format !== 1 || manifest.ownerId !== ownerId ||
      manifest.sheetId !== sheetId || manifest.generation !== itemGeneration ||
      !Array.isArray(manifest.entries) || manifest.entries.length > MAX_FIXTURE_ITEMS)
    return { status: "incoherent" };

  const assetIds = new Set<string>();
  const deviceIds = new Set<string>();
  for (const asset of sheet.assets as unknown[]) {
    if (!isPrivateEffectRecord(asset) || !isInventoryKey(asset.id) || assetIds.has(asset.id)) return { status: "incoherent" };
    assetIds.add(asset.id);
    if (asset.kind === "device") deviceIds.add(asset.id);
  }
  const entries: { itemId: string; recordRevision: number }[] = [];
  const seen = new Set<string>();
  for (const entry of manifest.entries as unknown[]) {
    if (!isPrivateEffectRecord(entry) || !isInventoryKey(entry.itemId) || !deviceIds.has(entry.itemId) ||
        seen.has(entry.itemId) || !isPrivateEffectRevision(entry.recordRevision))
      return { status: "incoherent" };
    seen.add(entry.itemId);
    entries.push({ itemId: entry.itemId, recordRevision: entry.recordRevision });
  }

  const explicitRoots = [];
  const snapshots = entries.length ? await tx.getAll(...entries.map(({ itemId }) => refs.item(itemId))) : [];
  for (const [index, entry] of entries.entries()) {
    const saved = snapshots[index]?.data();
    if (!saved || saved.ownerId !== ownerId || saved.sheetId !== sheetId ||
        saved.itemId !== entry.itemId || saved.recordRevision !== entry.recordRevision)
      return { status: "incoherent" };
    const root = parseCanonicalPowerSelection(saved.selection);
    if (!root) return { status: "incoherent" };
    explicitRoots.push({ root, owner: { kind: "item" as const, sheetId, itemId: entry.itemId } });
  }

  const views = partitionEffectReadViews({
    legacy: sheet.powers as Power[],
    knownGraph: { sheetId, sameSheetItemIds: deviceIds, explicitRoots },
    authorizedEncounterItemIds: new Set(),
  });
  if (views.status === "owned-rejected") return { status: "incoherent" };
  return { status: "ready", coordinates, sheet, manifest, items: views.inventoryItems.map(({ root, owner }) =>
    ({ itemId: owner.itemId, effect: root })) };
}
