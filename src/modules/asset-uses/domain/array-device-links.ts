import type { CharacterAsset } from "@/modules/character-assets/domain/types";
import { findAlternateArrayMembership, type AlternateArrayMembership } from "@/modules/powers/domain/alternate-array-membership";
import type { Power } from "@/modules/powers/domain/types";

type LinkedArrayDevice =
  | { kind: "none" }
  | { kind: "invalid" }
  | { kind: "device"; asset: CharacterAsset };

/** An array belongs to one Device via the root, never to a Device per mode.
 * Redundant child links to that same Device are compatible with imported sheets. */
export function resolveArrayDevice(
  assets: readonly CharacterAsset[],
  membership: AlternateArrayMembership,
): LinkedArrayDevice {
  const linked = assets.filter((asset) =>
    asset.linkedPowerIds?.some((id) => membership.memberIds.includes(id)),
  );
  if (!linked.length) return { kind: "none" };
  const [asset] = linked;
  if (linked.length !== 1 || asset.kind !== "device" || typeof asset.id !== "string" || !asset.id.trim() ||
      !asset.linkedPowerIds?.includes(membership.arrayId) ||
      asset.linkedPowerIds.some((id) => typeof id !== "string" || !id.trim()) ||
      new Set(asset.linkedPowerIds).size !== asset.linkedPowerIds.length ||
      assets.filter((entry) => entry.id === asset.id).length !== 1)
    return { kind: "invalid" };
  return { kind: "device", asset };
}

export function expandDeviceArrayLinks(
  asset: CharacterAsset,
  assets: readonly CharacterAsset[],
  powers: readonly Power[],
): CharacterAsset | undefined {
  if (asset.kind !== "device" || !asset.linkedPowerIds?.length ||
      new Set(asset.linkedPowerIds).size !== asset.linkedPowerIds.length) return undefined;
  const ids = new Set<string>();
  for (const id of asset.linkedPowerIds) {
    if (typeof id !== "string" || !id.trim()) return undefined;
    const membership = findAlternateArrayMembership(powers, id);
    if (!membership) {
      const roots = powers.filter((power) => power.id === id);
      if (roots.length !== 1 || (roots[0].alternatives !== undefined &&
          (!Array.isArray(roots[0].alternatives) || roots[0].alternatives.length)))
        return undefined;
      ids.add(id);
      continue;
    }
    const associated = resolveArrayDevice(assets, membership);
    if (associated.kind !== "device" || associated.asset.id !== asset.id) return undefined;
    for (const memberId of membership.memberIds) ids.add(memberId);
  }
  return { ...asset, linkedPowerIds: [...ids] };
}
