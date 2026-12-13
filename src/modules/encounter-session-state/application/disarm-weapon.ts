import { getEquipmentAttackPenalty, getSessionEquipmentAvailability } from "@/modules/character-assets/domain/session-equipment";
import type { SessionState } from "@/modules/session-state";

export function listReadyDisarmWeapons(session: SessionState, actorId: string) {
  const actor = Object.hasOwn(session.participants, actorId)
    ? session.participants[actorId]
    : undefined;
  if (!actor || actor.kind === "object") return [];
  return (actor.equipmentAssets ?? []).flatMap((asset) => {
    const profile = asset.profile;
    const equipment = actor.sessionEquipment;
    const grouped = Object.hasOwn(asset, "alternateEquipment");
    const availability = grouped ? getSessionEquipmentAvailability(session, actorId, asset.id) : undefined;
    const damagePenalty = getEquipmentAttackPenalty(session, actorId, asset.id);
    if (
      asset.kind !== "equipment" ||
      profile?.kind !== "weapon" ||
      (profile.category !== "melee" && profile.category !== "ranged") ||
      !["dano", "damage"].includes(profile.effect?.effectId ?? "") ||
      !Number.isSafeInteger(profile.effect.rank) ||
      profile.effect.rank < 1 ||
      !(
        actor.onHandAssetIds?.includes(asset.id) ||
        equipment?.readyWeaponIds?.includes(asset.id)
      ) ||
      equipment?.stowedWeaponIds?.includes(asset.id) ||
      equipment?.depletedWeaponIds?.includes(asset.id) ||
      (grouped && availability?.status !== "ready" && availability?.status !== "on-hand") ||
      damagePenalty === undefined
    )
      return [];
    return [{ id: asset.id, name: asset.name, profile, ...(damagePenalty ? { damagePenalty } : {}) }];
  });
}

export function getDisarmAttackPenalty(
  range: "close" | "ranged",
  improved: boolean,
) {
  // Deluxe Hero's Handbook, pp. 136 and 247. The advantage removes
  // the maneuver penalty, not independent penalties from distance or cover.
  return improved ? 0 : range === "close" ? -2 : -5;
}
