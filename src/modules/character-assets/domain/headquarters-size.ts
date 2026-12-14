import type { EquipmentHeadquartersSize } from "./types";

export const HEADQUARTERS_SIZES = [
  "miniscule",
  "fine",
  "diminutive",
  "tiny",
  "small",
  "medium",
  "large",
  "huge",
  "gargantuan",
  "colossal",
  "awesome",
] as const;

const HEADQUARTERS_SIZE_COSTS: Readonly<
  Record<EquipmentHeadquartersSize, number>
> = {
  miniscule: -4,
  fine: -3,
  diminutive: -2,
  tiny: -1,
  small: 0,
  medium: 1,
  large: 2,
  huge: 3,
  gargantuan: 4,
  colossal: 5,
  awesome: 6,
};

export function getHeadquartersSizeEquipmentCost(
  size: EquipmentHeadquartersSize,
): number {
  return HEADQUARTERS_SIZE_COSTS[size];
}
