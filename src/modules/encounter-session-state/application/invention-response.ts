import type { inventionRecipeReview } from "./invention-recipe";
import type { InventionPurchaseQuote } from "./invention-acquisition";
import type { projectInventionForOwner } from "@/modules/advantages/domain/invention-project";
import type { InventionMethod } from "@/modules/advantages/domain/invention-work-plan";

export interface InventionView {
  stage: "recipe-draft" | "rush-offer" | "active";
  project: ReturnType<typeof projectInventionForOwner>;
  thisScene: boolean;
  canAcceptRenew: boolean;
  canAcceptRush: boolean;
  draftRushRevision?: number;
  canOfferPurchase?: true;
  purchaseOffer?: InventionPurchaseQuote;
  purchased?: InventionPurchaseQuote;
  sheetVersion?: number;
  recipeAttackReview?: readonly { effectId: string; label: string }[];
  recipeReview?: ReturnType<typeof inventionRecipeReview>;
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
    modeId?: string;
    points?: number;
    source: "sheet" | "gm-library";
    attackBonuses: readonly { effectId: string; label: string }[];
  }[];
}
