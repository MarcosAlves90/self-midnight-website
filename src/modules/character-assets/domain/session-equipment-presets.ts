import type {
  CharacterAsset,
  EquipmentWeaponProfile,
  EquipmentArmorProfile,
} from "./types";

export type SessionEquipmentPreset = "light-pistol" | "leather" | "chain-mail";

export const SESSION_EQUIPMENT_IDS = [
  "light-pistol",
  "leather",
  "chain-mail",
] as const;

interface Preset {
  label: string;
  pointCost: number;
  profile: EquipmentWeaponProfile | EquipmentArmorProfile;
}

export const SESSION_EQUIPMENT_PRESETS: Readonly<
  Record<SessionEquipmentPreset, Preset>
> = {
  "light-pistol": {
    label: "Pistola leve",
    pointCost: 6,
    profile: {
      kind: "weapon",
      category: "ranged",
      effect: { effectId: "dano", rank: 3 },
      criticalRange: 20,
      sessionPreset: "light-pistol",
    },
  },
  leather: {
    label: "Armadura de couro",
    pointCost: 1,
    profile: {
      kind: "armor",
      category: "archaic",
      protectionRank: 1,
      sessionPreset: "leather",
    },
  },
  "chain-mail": {
    label: "Cota de malha",
    pointCost: 3,
    profile: {
      kind: "armor",
      category: "archaic",
      protectionRank: 3,
      sessionPreset: "chain-mail",
    },
  },
};

export function getSessionEquipmentPreset(
  asset: CharacterAsset,
): SessionEquipmentPreset | undefined {
  if (asset.kind !== "equipment") return;
  const p = asset.profile;
  if (
    p?.kind === "weapon" &&
    p.sessionPreset === "light-pistol" &&
    asset.pointCost === 6 &&
    p.category === "ranged" &&
    p.effect?.effectId === "dano" &&
    p.effect.rank === 3 &&
    p.effect.strengthBased !== true &&
    !p.effect.descriptors?.length &&
    p.criticalRange === 20
  )
    return p.sessionPreset;
  if (
    p?.kind === "armor" &&
    (p.sessionPreset === "leather" || p.sessionPreset === "chain-mail") &&
    p.category === "archaic" &&
    !p.limitedTo &&
    !p.impervious &&
    !p.activeDefenseBonus &&
    asset.pointCost === SESSION_EQUIPMENT_PRESETS[p.sessionPreset].pointCost &&
    p.protectionRank === asset.pointCost
  )
    return p.sessionPreset;
}
