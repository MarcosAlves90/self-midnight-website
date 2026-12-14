import type { CharacterAsset, EquipmentCatalogSource } from "./types";

export function parseEquipmentCatalogSource(value: unknown): EquipmentCatalogSource | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const row = value as Record<string, unknown>;
  if (Object.keys(row).length !== 2 || !Object.hasOwn(row, "id") || !Object.hasOwn(row, "version") ||
      typeof row.id !== "string" || !/^(legacy|midnight)-[a-z0-9-]{1,75}$/.test(row.id) ||
      typeof row.version !== "number" || !Number.isSafeInteger(row.version) || row.version < 1) return;
  return { id: row.id, version: row.version };
}

/** Allowed generic character writes carry no authority to assign provenance. */
export function withoutEquipmentCatalogSource(asset: CharacterAsset): CharacterAsset {
  if (!asset || typeof asset !== "object" || !Object.hasOwn(asset, "catalogSource")) return asset;
  const { catalogSource: _untrusted, ...rest } = asset;
  return rest;
}

export function readCatalogAssetOrigins(value: unknown): Map<string, EquipmentCatalogSource> {
  const origins = new Map<string, EquipmentCatalogSource>();
  if (!Array.isArray(value)) return origins;
  for (const row of value) {
    if (!row || typeof row !== "object" || typeof row.assetId !== "string" || !row.assetId.trim() ||
        row.assetId.length > 180 || origins.has(row.assetId)) continue;
    const source = parseEquipmentCatalogSource(row.source);
    if (source) origins.set(row.assetId, source);
  }
  return origins;
}

/** A client-controlled property nested in assets is never a lineage receipt. */
export function projectEquipmentCatalogSources(assets: readonly CharacterAsset[], records: unknown): CharacterAsset[] {
  const origins = readCatalogAssetOrigins(records);
  return assets.map((row) => {
    const asset = withoutEquipmentCatalogSource(row);
    const source = asset && origins.get(asset.id);
    return source ? { ...asset, catalogSource: source } : asset;
  });
}
