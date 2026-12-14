import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import type { Power } from "@/modules/powers/domain/types";
import type { AbsentAbilityId, SessionState } from "../../session-state";

export const CHARACTER_DEFENSE_IDS = [
  "aparar",
  "esquiva",
  "fortitude",
  "resistencia",
  "vontade",
] as const;

export const PURCHASABLE_DEFENSE_IDS = CHARACTER_DEFENSE_IDS.filter((id) => id !== "resistencia");

export type CharacterDefenseId = (typeof CHARACTER_DEFENSE_IDS)[number];
export type DefenseManualBonuses = Partial<Record<CharacterDefenseId, number>>;
export type CharacterDefenseValues = Record<CharacterDefenseId, number> & {
  /** Persistent custom adjustments, excluded from purchased rank and PP accounting. */
  manualBonuses?: DefenseManualBonuses;
};

export interface CharacterDefenseProjectionInput {
  /** For active attack targets only; ordinary ratings and Dodge resistance omit it. */
  activeDefenseCircumstance?: number;
  /** Scoped internal projection input from a verified shield capability. */
  activeDefenseEquipment?: number;
  /** PL check: do not let transient active-defense conditions free budget. */
  ignoreTransientActiveDefense?: boolean;
  attributes: readonly { id: string; value: number }[];
  defenses?: Partial<CharacterDefenseValues>;
  powers?: readonly Power[];
  advantages?: readonly AdvantageInstance[];
  session?: SessionState;
  participantId?: string;
  encounterVulnerable?: boolean;
  encounterDefenseless?: boolean;
}

export interface ProjectedCharacterDefense {
  id: CharacterDefenseId;
  attributeId: string;
  base: number;
  invested: number;
  manualBonus: number;
  /** Lost ranks of the underlying ability; the session ledger stores PP. */
  weakened: number;
  absentAbilities?: readonly AbsentAbilityId[];
  total: number;
}

export type CharacterDefenseProjection = Readonly<
  Record<CharacterDefenseId, ProjectedCharacterDefense>
>;

export interface CharacterToughnessProjectionInput extends CharacterDefenseProjectionInput {
  powerLevel?: number;
  /** Collect named permanent effects already being counted, without recalculating totals. */
  includePermanentProtectionSources?: boolean;
  powers?: readonly Power[];
  advantages?: readonly AdvantageInstance[];
}

export interface PermanentProtectionSource {
  id: string;
  effect: string;
  power: string;
  arrangement?: string;
  delta: number;
}

type EquipmentDefenseReason = "non-stacking" | "power-level" | "missing-sheet";

export interface CharacterToughnessProjection {
  permanentProtectionSources?: readonly PermanentProtectionSource[];
  borrowedDevice?: { assetId: string; name: string; rank: number; applied: boolean };
  equipment?: {
    protection?: { assetId: string; name: string; rank: number; impervious: number; applied: boolean; reason?: EquipmentDefenseReason };
    shield?: { assetId: string; name: string; rank: number; applied: boolean; reason?: EquipmentDefenseReason };
  };
  defenses: CharacterDefenseProjection;
  base: ProjectedCharacterDefense;
  protection: number;
  impervious: number;
  defensiveRoll: number;
  defensiveRollActive: boolean;
  total: number;
}
