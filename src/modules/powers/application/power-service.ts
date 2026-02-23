import type {
  Effect,
  EffectOptions,
  Modifier,
  ModifierInstance,
  Power,
} from "@/components/pages/status/powers/types";
import {
  calculatePowerCostDomain,
  calculatePowerTotalCostDomain,
} from "../domain/power-cost";
import { checkPowerLimitDomain } from "../domain/power-validation";
import { filterModifiersForEffects } from "./modifier-filter";
import {
  toDomainEffectOptions,
  toDomainEffects,
  toDomainModifierInstances,
  toDomainModifiers,
  toDomainPower,
} from "./mappers";

export const calculatePowerCost = (
  selectedEffects: Effect[],
  selectedModifierInstances: ModifierInstance[],
  effectOptions: Record<string, EffectOptions>,
  fallbackRank: number = 1,
): number => {
  return calculatePowerCostDomain(
    toDomainEffects(selectedEffects),
    toDomainModifierInstances(selectedModifierInstances),
    toDomainEffectOptions(effectOptions),
    fallbackRank,
  );
};

export const calculatePowerTotalCost = (power: Power): number => {
  return calculatePowerTotalCostDomain(toDomainPower(power));
};

export const filterModifiers = (
  modifiers: Modifier[],
  searchTerm: string,
  selectedEffects: Effect[],
): Modifier[] => {
  return filterModifiersForEffects(
    toDomainModifiers(modifiers),
    searchTerm,
    toDomainEffects(selectedEffects),
  );
};

export const checkPowerLimit = (power: Power, powerLevel: number): boolean => {
  return checkPowerLimitDomain(toDomainPower(power), powerLevel);
};
