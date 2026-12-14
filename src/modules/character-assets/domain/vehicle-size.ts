import type { EquipmentVehicleSize, EquipmentVehicleSizeBaseline } from "./types";

/** Medium is the unpriced starting category; each larger category adds one EP. */
export const VEHICLE_SIZES = ["medium", "large", "huge", "gargantuan", "colossal", "awesome"] as const;

const BASES: Readonly<Record<EquipmentVehicleSize, EquipmentVehicleSizeBaseline>> = {
  medium: { strength: 0, toughness: 5, defense: 0 },
  large: { strength: 4, toughness: 7, defense: -1 },
  huge: { strength: 8, toughness: 9, defense: -2 },
  gargantuan: { strength: 12, toughness: 11, defense: -4 },
  colossal: { strength: 16, toughness: 13, defense: -8 },
  awesome: { strength: 20, toughness: 15, defense: -12 },
};

export function getVehicleSizeBaseline(size: EquipmentVehicleSize): EquipmentVehicleSizeBaseline {
  return { ...BASES[size] };
}
