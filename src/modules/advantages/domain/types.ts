import type { FavoredEnvironmentFocus } from "./favored-environment";
import type { FavoredFoeFocus } from "./favored-foe";
import type { BenefitSelection } from "./benefit-profile";
import type { SecondChanceFocus } from "./second-chance";
import type { DazeSkillId } from "./daze-focus";
import type { UltimateEffortFocus } from "./fortune-advantage-profile";
import type { ImprovedCriticalAttack, PreciseAttackFocus } from "./combat-advantage-profile";

export type AdvantageCategory = "combate" | "pericia" | "sorte" | "geral";

export type AdvantageRankLimit = {
  kind: "half_power_level";
};

export interface AdvantageDefinition {
  id: string;
  name: string;
  category: AdvantageCategory;
  ranked: boolean;
  maxRanks?: number;
  rankLimit?: AdvantageRankLimit;
  costPerRank: 1;
  summary: string;
}

export interface AdvantageInstance {
  id: string;
  advantageId: string;
  ranks: number;
  notes?: string;
  extension?: string;
  /** Additional languages from the Idiomas advantage; native language is not counted. */
  additionalLanguages?: string[];
  masteredSkillIds?: Array<string | null>;
  favoredEnvironmentFocus?: FavoredEnvironmentFocus;
  favoredFoeFocus?: FavoredFoeFocus;
  benefitSelections?: BenefitSelection[];
  fascinateSkillIds?: string[];
  dazeSkillIds?: DazeSkillId[];
  secondChanceFocuses?: SecondChanceFocus[];
  /** Sheet selection; free-text notes never grant a combat mechanic. */
  improvedCriticalAttack?: ImprovedCriticalAttack;
  preciseAttackFocuses?: PreciseAttackFocus[];
  ultimateEffortFocuses?: UltimateEffortFocus[];
  /** Personal sheet reference; entitlement is determined live, never by this ID. */
  companionCharacterId?: string;
  [key: string]: unknown;
}
