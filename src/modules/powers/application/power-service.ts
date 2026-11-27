import type {
  Effect,
  EffectOptions,
  Modifier,
  ModifierInstance,
  Power,
} from "../domain/types";
import {
  calculatePowerCostDomain,
  calculatePowerTotalCostDomain,
} from "../domain/power-cost";
import { checkPowerLimitDomain } from "../domain/power-validation";
import { filterModifiersForEffects } from "./modifier-filter";

export const calculatePowerCost = (
  selectedEffects: Effect[],
  selectedModifierInstances: ModifierInstance[],
  effectOptions: Record<string, EffectOptions>,
  fallbackRank: number = 1,
  allowRemovable: boolean = true,
): number => {
  return calculatePowerCostDomain(
    selectedEffects,
    selectedModifierInstances,
    effectOptions,
    fallbackRank,
    allowRemovable,
  );
};

export const calculatePowerTotalCost = (power: Power): number => {
  return calculatePowerTotalCostDomain(power);
};

export const filterModifiers = (
  modifiers: Modifier[],
  searchTerm: string,
  selectedEffects: Effect[],
): Modifier[] => {
  return filterModifiersForEffects(modifiers, searchTerm, selectedEffects);
};

export const checkPowerLimit = (power: Power, powerLevel: number): boolean => {
  return checkPowerLimitDomain(power, powerLevel);
};
