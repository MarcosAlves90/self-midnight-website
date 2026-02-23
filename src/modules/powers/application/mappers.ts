import type {
  Effect as DomainEffect,
  EffectOptions as DomainEffectOptions,
  Modifier as DomainModifier,
  ModifierInstance as DomainModifierInstance,
  Power as DomainPower,
} from "../domain/types";
import type {
  Effect as UiEffect,
  EffectOptions as UiEffectOptions,
  Modifier as UiModifier,
  ModifierInstance as UiModifierInstance,
  Power as UiPower,
} from "@/components/pages/status/powers/types";

/**
 * Nesta etapa os contratos são equivalentes (shape idêntico),
 * então os mapeamentos são identity mappings tipados.
 * Isso cria uma fronteira explícita para futura evolução dos contratos.
 */
export const toDomainEffect = (effect: UiEffect): DomainEffect => effect;
export const toDomainEffectOptions = (
  options: Record<string, UiEffectOptions>,
): Record<string, DomainEffectOptions> => options;
export const toDomainModifier = (modifier: UiModifier): DomainModifier => modifier;
export const toDomainModifierInstance = (
  instance: UiModifierInstance,
): DomainModifierInstance => instance;
export const toDomainPower = (power: UiPower): DomainPower => power;

export const toDomainEffects = (effects: UiEffect[]): DomainEffect[] =>
  effects.map(toDomainEffect);

export const toDomainModifiers = (modifiers: UiModifier[]): DomainModifier[] =>
  modifiers.map(toDomainModifier);

export const toDomainModifierInstances = (
  instances: UiModifierInstance[],
): DomainModifierInstance[] => instances.map(toDomainModifierInstance);
