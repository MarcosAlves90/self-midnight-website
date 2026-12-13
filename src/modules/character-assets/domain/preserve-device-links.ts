import { findAlternateArrayMembership } from "../../powers/domain/alternate-array-membership";
import type { Power } from "../../powers/domain/types";
import type { CharacterAsset } from "./types";

type SheetLinks = { assets: readonly CharacterAsset[]; powers: readonly Power[] };

function collectInvalidLinks(sheet: SheetLinks): Map<string, CharacterAsset> {
  const problems = new Map<string, CharacterAsset>();
  const roots = new Map<string, number>();
  const powers = sheet.powers.filter((power) => typeof power?.id === "string");
  for (const { id } of powers) roots.set(id, (roots.get(id) ?? 0) + 1);
  const groups = new Map<string, ReturnType<typeof findAlternateArrayMembership>>();
  const claims = new Map<string, CharacterAsset[]>();
  for (const asset of sheet.assets) {
    if (asset?.kind !== "device" || !Array.isArray(asset.linkedPowerIds)) continue;
    for (const id of asset.linkedPowerIds) {
      if (typeof id !== "string" || !id.trim()) continue;
      if (!groups.has(id)) groups.set(id, findAlternateArrayMembership(powers, id));
      const array = groups.get(id);
      // Imported root+member aliases are preserved if the root is still valid.
      const root = array?.arrayId ?? id;
      if (roots.get(root) !== 1 ||
          (array && id !== root && !asset.linkedPowerIds.includes(root)))
        problems.set(JSON.stringify(["missing", asset.id, id]), asset);
      if (asset.linkedPowerIds.filter((candidate) => candidate === id).length > 1)
        problems.set(JSON.stringify(["duplicate", asset.id, id]), asset);
      const owners = claims.get(root) ?? [];
      if (owners.every((owner) => owner.id !== asset.id)) owners.push(asset);
      claims.set(root, owners);
    }
  }
  for (const [root, owners] of claims) {
    if (owners.length > 1) {
      for (const owner of owners)
        problems.set(JSON.stringify(["conflict", root, ...owners.map(({ id }) => id).sort(), owner.id]), owner);
    }
  }
  return problems;
}

/** Preserve unrelated existing legacy problems, but do not introduce new
 * missing or competing links on normal editor paths. Historical frozen
 * encounter snapshots are deliberately not read or rewritten here. */
export function getAffectedDevices(before: SheetLinks, next: SheetLinks): CharacterAsset[] {
  const prior = collectInvalidLinks(before);
  const affected = new Map<string, CharacterAsset>();
  for (const [key, asset] of collectInvalidLinks(next))
    if (!prior.has(key)) affected.set(asset.id, asset);
  return [...affected.values()];
}

export function assertDeviceLinksPreserved(before: SheetLinks, next: SheetLinks): void {
  const affected = getAffectedDevices(before, next);
  if (affected.length)
    throw new Error("Revise os vínculos no Inventário antes de alterar os poderes: " +
      affected.map(({ name }) => name).join(", ") + ".");
}
