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
  masteredSkillIds?: Array<string | null>;
  /** Personal sheet reference; entitlement is determined live, never by this ID. */
  companionCharacterId?: string;
  [key: string]: unknown;
}
