import type { EnhancedBuildRow } from "./enhanced-trait-build";
import type { AfflictionContextualNature } from "../../advantages/domain/affliction-advantage-context";
export type ActionType =
  | "padrao"
  | "movimento"
  | "livre"
  | "reacao"
  | "nenhuma";

export type RangeType =
  | "pessoal"
  | "perto"
  | "distancia"
  | "percepcao"
  | "graduacao";

export type DurationType =
  | "instantaneo"
  | "concentracao"
  | "sustentado"
  | "continuo"
  | "permanente";

export type EffectCategory =
  | "ataque"
  | "controle"
  | "defesa"
  | "geral"
  | "movimento"
  | "sensorial";

export type ModifierRankBasis = "modifier" | "effect";

export interface ModifierEffectPricing {
  costPerRank?: number;
  isFlat?: boolean;
  rankBasis?: ModifierRankBasis;
}

export interface Modifier {
  id: string;
  name: string;
  type: "extra" | "falha";
  costPerRank: number;
  isFlat?: boolean;
  description: string;
  appliesTo?: string[];
  pricingByEffect?: Record<string, ModifierEffectPricing>;
}

export interface ModifierInstance {
  id: string;
  modifierId: string;
  modifier: Modifier;
  customDescription?: string;
  options?: Record<string, unknown>;
  appliesTo?: string[];
}

export interface Effect {
  id: string;
  name: string;
  baseCost: number;
  description: string;
  category: EffectCategory;
  action: ActionType;
  range: RangeType;
  duration: DurationType;
}

export interface EffectOptions {
  aflicaoContextualNature?: AfflictionContextualNature;
  /** ID of a compatible sheet specialty; null explicitly uses no specialty. */
  attackProfileSkillId?: string | null;
  customName?: string;
  sub?: string;
  description?: string;
  ppCost?: number;
  enhancedTraitRows?: readonly EnhancedBuildRow[];
  rank?: number;
  action?: ActionType;
  range?: RangeType;
  duration?: DurationType;
  reactionTrigger?: ReactionTriggerDefinition;
  [key: string]: unknown;
}

export interface ReactionTriggerDefinition {
  kind: string;
  description: string;
}

export interface PowerImage {
  url: string;
  publicId: string;
  position?: "top" | "center" | "bottom" | "left" | "right";
}

export interface Power {
  id: string;
  name: string;
  primaryArrangementName?: string;
  /** Legacy member-scoped descriptors that move with a promoted alternative. */
  primaryArrangementDescriptors?: string[];
  effects: Effect[];
  rank: number;
  descriptors: string[];
  /** Narrative tags keyed by the member’s own effect IDs; never mechanical options. */
  effectDescriptors?: Record<string, string[]>;
  modifiers: ModifierInstance[];
  notes?: string;
  effectOptions?: Record<string, EffectOptions>;
  alternatives?: Power[];
  image?: PowerImage;
}
