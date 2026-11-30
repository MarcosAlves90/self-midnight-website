import type { projectInventionForOwner } from "@/modules/advantages/domain/invention-project";
import type { InventionMethod } from "@/modules/advantages/domain/invention-work-plan";

export interface InventionView {
  stage: "rush-offer" | "active";
  project: ReturnType<typeof projectInventionForOwner>;
  thisScene: boolean;
  canAcceptRenew: boolean;
  canAcceptRush: boolean;
  ruling?: {
    flaw: boolean;
    mayHaveMishap: boolean;
    clockStart: number;
    difficulty: number;
  };
}
export interface InventionOptions {
  methods: readonly InventionMethod[];
  recipes: readonly {
    id: string;
    name: string;
    source: "sheet" | "gm-library";
    attackBonuses: readonly { effectId: string; label: string }[];
  }[];
}
