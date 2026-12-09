import type { CharacterConstructProfile } from "@/modules/constructs/domain/types";
import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import type { CharacterAsset } from "@/modules/character-assets";
import type { Power } from "@/modules/powers/domain/types";

export interface CharacterBudgetInput {
  powerLevel: number;
  extraPoints: number;
  awardedPowerPoints?: number;
  constructProfile?: CharacterConstructProfile;
  attributes: Array<{ id: string; value: number }>;
  defenses: {
    aparar: number;
    esquiva: number;
    fortitude: number;
    resistencia: number;
    vontade: number;
  };
  skills: Array<{
    id?: string;
    attribute?: string;
    parentId?: string;
    specialization?: string;
    value?: number;
    others?: number;
    isTemplate?: boolean;
  }>;
  advantages: AdvantageInstance[];
  powers: Power[];
  assets?: CharacterAsset[];
}

export interface PowerPointBreakdown {
  initial: number;
  spentByCategory: {
    attributes: number;
    defenses: number;
    skills: number;
    advantages: number;
    powers: number;
  };
  totalSpent: number;
  remaining: number;
}
