import { quoteHeadquartersConstruction } from "./headquarters-construction";
import { getAlternateVehicleGroup } from "./alternate-vehicles";
import { quoteEquipmentCapability } from "./operational-equipment-capability";
import type { AlternateEquipmentKind, CharacterAsset } from "./types";

export interface AlternateEquipmentSelection {
  groupId: string;
  label: string;
  memberIds: readonly string[];
  kind?: AlternateEquipmentKind;
  /** Existing or requested base wins a tie, never a higher canonical price. */
  baseAssetId?: string;
}

export type AlternateEquipmentQuote =
  | {
      status: "quoted";
      groupId: string;
      label: string;
      baseAssetId: string;
      kind?: AlternateEquipmentKind;
      total: number;
      members: readonly {
        assetId: string;
        fullPoints: number;
        points: number;
      }[];
    }
  | {
      status: "rejected";
      reason:
        | "invalid-group"
        | "missing-member"
        | "unsupported-member"
        | "incompatible-financing"
        | "invalid-price";
    };

function validKey(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9_.:-]{0,159}$/i.test(value);
}

export function getAlternateEquipmentMemberPrice(
  asset: CharacterAsset, kind: AlternateEquipmentKind | undefined,
): number | undefined {
  if (kind === "headquarters") {
    if (asset.kind !== "equipment" || asset.profile?.kind !== "headquarters") return;
    const quote = quoteHeadquartersConstruction(asset.profile);
    return quote.status === "priced" ? quote.points : undefined;
  }
  const quote = quoteEquipmentCapability(asset);
  return quote.status === "certified" ? quote.points : undefined;
}

/** Re-derive each fictional item's ordinary PE from its own profile, never from a declared total. */
export function quoteAlternateEquipmentGroup(
  assets: readonly CharacterAsset[],
  selection: AlternateEquipmentSelection,
): AlternateEquipmentQuote {
  const { groupId, label, memberIds, baseAssetId: preferred, kind } = selection;
  if (
    !validKey(groupId) ||
    typeof label !== "string" ||
    !label.trim() ||
    label.trim().length > 96 ||
    !Array.isArray(memberIds) ||
    memberIds.length < 2 ||
    memberIds.length > 24 ||
    !memberIds.every(validKey) ||
    new Set(memberIds).size !== memberIds.length ||
    (kind !== undefined && kind !== "item-modes" && kind !== "headquarters") ||
    (preferred !== undefined &&
      (!validKey(preferred) || !memberIds.includes(preferred)))
  )
    return { status: "rejected", reason: "invalid-group" };

  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  if (byId.size !== assets.length)
    return { status: "rejected", reason: "invalid-group" };

  const members: { assetId: string; fullPoints: number; points: number }[] = [];
  for (const assetId of memberIds) {
    const asset = byId.get(assetId);
    if (!asset) return { status: "rejected", reason: "missing-member" };
    if (
      asset.alternateVehicle ||
      asset.campaignVehicleCostShare ||
      asset.campaignVehicleContribution
    )
      return { status: "rejected", reason: "incompatible-financing" };
    const price = getAlternateEquipmentMemberPrice(asset, kind);
    if (price === undefined)
      return { status: "rejected", reason: "unsupported-member" };
    members.push({ assetId, fullPoints: price, points: 1 });
  }

  const mostExpensive = Math.max(
    ...members.map(({ fullPoints }) => fullPoints),
  );
  const tied = members.filter(({ fullPoints }) => fullPoints === mostExpensive);
  const base =
    tied.find(({ assetId }) => assetId === preferred) ??
    tied.reduce((first, member) =>
      member.assetId < first.assetId ? member : first,
    );
  base.points = mostExpensive;
  const total = mostExpensive + members.length - 1;
  if (!Number.isSafeInteger(total))
    return { status: "rejected", reason: "invalid-price" };
  return {
    status: "quoted",
    groupId,
    label: label.trim(),
    baseAssetId: base.assetId,
    ...(kind ? { kind } : {}),
    total,
    members,
  };
}

type QuotedGroup = Extract<AlternateEquipmentQuote, { status: "quoted" }>;

function storedMembership(value: CharacterAsset["alternateEquipment"]) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some(
      (key) => !["groupId", "label", "baseAssetId", "kind"].includes(key),
    ) ||
    (value.kind !== undefined && value.kind !== "item-modes" && value.kind !== "headquarters") ||
    !validKey(value.groupId) ||
    !validKey(value.baseAssetId) ||
    typeof value.label !== "string" ||
    !value.label.trim() ||
    value.label.trim() !== value.label ||
    value.label.length > 96
  )
    return;
  return value;
}

/** An incomplete, crossed or mispriced membership grants neither a discount nor a runtime mode. */
export function readAlternateEquipmentGroup(
  assets: readonly CharacterAsset[],
  groupId: string,
): QuotedGroup | undefined {
  const items = assets.filter(
    (asset) => asset.alternateEquipment?.groupId === groupId,
  );
  const first = storedMembership(items[0]?.alternateEquipment);
  if (
    !first ||
    items.some((asset) => {
      const row = storedMembership(asset.alternateEquipment);
      return (
        !row ||
        row.baseAssetId !== first.baseAssetId ||
        row.label !== first.label ||
        row.kind !== first.kind
      );
    })
  )
    return;

  const quote = quoteAlternateEquipmentGroup(assets, {
    ...first,
    memberIds: items.map(({ id }) => id),
  });
  if (
    quote.status !== "quoted" ||
    quote.baseAssetId !== first.baseAssetId ||
    quote.members.some(
      (member, index) => items[index].pointCost !== member.fullPoints,
    )
  )
    return;
  return quote;
}

/** Original item prices are retained; a verified group carries the separate budget charge. */
export function getAlternateEquipmentCharges(
  assets: readonly CharacterAsset[],
) {
  const result = new Map<string, number>();
  const groups = new Set(
    assets.map(
      ({ alternateEquipment }) => storedMembership(alternateEquipment)?.groupId,
    ),
  );
  for (const groupId of groups) {
    if (groupId === undefined) continue;
    const group = readAlternateEquipmentGroup(assets, groupId);
    for (const member of group?.members ?? [])
      result.set(member.assetId, member.points);
  }
  return result;
}

export type AlternateEquipmentChange =
  | {
      status: "ready";
      assets: readonly CharacterAsset[];
      previousPoints: number;
      nextPoints: number;
    }
  | {
      status: "rejected";
      reason:
        | Extract<AlternateEquipmentQuote, { status: "rejected" }>["reason"]
        | "membership-conflict"
        | "price-mismatch";
    };

export function planAlternateEquipmentChange(
  assets: readonly CharacterAsset[],
  selection: AlternateEquipmentSelection,
): AlternateEquipmentChange {
  if (!validKey(selection.groupId) || !Array.isArray(selection.memberIds))
    return { status: "rejected", reason: "invalid-group" };

  const touched = assets.filter(
    (asset) => asset.alternateEquipment?.groupId === selection.groupId,
  );
  const previous = readAlternateEquipmentGroup(assets, selection.groupId);
  if (touched.length && !previous)
    return { status: "rejected", reason: "invalid-group" };

  const dissolve = selection.memberIds.length === 0 && previous !== undefined;
  const next = dissolve
    ? undefined
    : quoteAlternateEquipmentGroup(assets, selection);
  if (next?.status === "rejected") return next;
  if (!next && !dissolve)
    return { status: "rejected", reason: "invalid-group" };

  const proposed = new Map(
    next?.members.map((member) => [member.assetId, member]) ?? [],
  );
  const before = new Map(
    previous?.members.map((member) => [member.assetId, member]) ?? [],
  );
  const membership = next && {
    groupId: next.groupId,
    label: next.label,
    baseAssetId: next.baseAssetId,
    ...(next.kind ? { kind: next.kind } : {}),
  };
  let previousPoints = 0;
  let nextPoints = 0;
  const updated: CharacterAsset[] = [];

  for (const asset of assets) {
    const newlySelected = proposed.get(asset.id);
    const old = before.get(asset.id);
    if (!newlySelected && !old) {
      updated.push(asset);
      continue;
    }
    if (newlySelected && !old && Object.hasOwn(asset, "alternateEquipment"))
      return { status: "rejected", reason: "membership-conflict" };
    if (newlySelected && asset.pointCost !== newlySelected.fullPoints)
      return { status: "rejected", reason: "price-mismatch" };
    previousPoints += old?.points ?? asset.pointCost;
    nextPoints += newlySelected?.points ?? asset.pointCost;
    const { alternateEquipment: _retired, ...original } = asset;
    updated.push(
      newlySelected && membership
        ? { ...original, alternateEquipment: membership }
        : original,
    );
  }
  if (
    !Number.isSafeInteger(previousPoints) ||
    !Number.isSafeInteger(nextPoints)
  )
    return { status: "rejected", reason: "invalid-price" };
  return { status: "ready", assets: updated, previousPoints, nextPoints };
}

/** Compatibility view only: existing vehicles keep their persisted price and funding model. */
export function listLegacyAlternateEquipmentGroups(
  assets: readonly CharacterAsset[],
) {
  const bases = new Set(
    assets.flatMap((asset) => asset.alternateVehicle?.baseVehicleAssetId ?? []),
  );
  return [...bases].flatMap((baseId) => {
    const group = getAlternateVehicleGroup(assets, baseId);
    if (!group) return [];
    return [
      {
        kind: "legacy-vehicle" as const,
        baseAssetId: group.baseVehicle.id,
        label: group.baseVehicle.name,
        members: group.vehicles.map((asset) => ({
          id: asset.id,
          points: asset.pointCost,
          fullPoints: asset.alternateVehicle?.fullPointCost ?? asset.pointCost,
        })),
      },
    ];
  });
}
