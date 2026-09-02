export type AdvantageCategory = "combate" | "pericia" | "sorte" | "geral";

export interface AdvantageDefinition {
  id: string;
  name: string;
  category: AdvantageCategory;
  ranked: boolean;
  maxRanks?: number;
  costPerRank: 1;
  summary: string;
}

export interface AdvantageInstance {
  id: string;
  advantageId: string;
  ranks: number;
  notes?: string;
  extension?: string;
  [key: string]: unknown;
}
