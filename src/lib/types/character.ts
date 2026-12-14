import type { CardTemplateV1 } from "@/modules/character-card-appearance/domain/card-template";
import type { Power } from "@/modules/powers/domain/types";
import type { AdvantageInstance } from "@/modules/advantages/domain/types";
import type { CharacterAsset } from "@/modules/character-assets";
import type { CharacterConstructProfile } from "@/modules/constructs";
import type { CampaignVehicleFundingRecord } from "@/modules/campaigns";

export interface Complication {
  id: string;
  name: string;
  description: string;
}

export interface IdentityData {
  name: string;
  heroName: string;
  alternateIdentity: string;
  gender: string;
  age: string;
  height: string;
  weight: string;
  eyes: string;
  hair: string;
  groupAffiliation: string;
  baseOfOperations: string;
  powerOrigin: string;
  motivation: string;
  placeOfBirth: string;
  occupation: string;
  favoriteColor: string;
  profileImage?: string;
  imagePosition?: number;
  history: string;
  complications: Complication[];
}

export type IdentityTextField = {
  [K in keyof IdentityData]-?: IdentityData[K] extends string | undefined
    ? K
    : never;
}[keyof IdentityData];

export interface Attribute {
  id: string;
  name: string;
  abbreviation: string;
  color: string;
  value: number;
  bonus?: number;
  type: "attribute";
  description?: string;
}

export interface Skill {
  id: string;
  name: string;
  attribute: string;
  abbreviation?: string;
  value?: number;
  others?: number;
  description?: string;
  onlyTrained?: boolean;
  action?: string;
  isTemplate?: boolean;
  parentId?: string;
  specialization?: string;
}

export interface SavedAttribute {
  id: string;
  value: number;
}

export interface SavedSkill {
  id: string;
  value?: number;
  others?: number;
  parentId?: string;
  specialization?: string;
}

// CharacterDocument returns hydrated types (Attributes and Skills) to avoid confusion
export interface CharacterDocument {
  id: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
  /** numeric monotonic version for optimistic locking */
  version: number;
  /** hidden from other admins */
  adminHidden?: boolean;
  identity: IdentityData;
  /** Only validated stored appearance, never a generic write field. */
  cardAppearance?: CardTemplateV1;
  attributes: Attribute[];
  skills: Skill[];
  powers: Power[];
  advantages: AdvantageInstance[];
  /** Equipamentos comuns e dispositivos vinculados a poderes. Ausente em fichas legadas. */
  assets?: CharacterAsset[];
  /** Somente leitura: registros de custo de veículos gerenciados pela campanha. */
  campaignVehicleFunding?: CampaignVehicleFundingRecord[];
  /** GM-awarded points protected from character-owner edits. */
  awardedPowerPoints?: number;
  /** Exceções estruturais de uma ficha Construct. Ausente em fichas legadas. */
  constructProfile?: CharacterConstructProfile;
  status: {
    powerLevel: number;
    extraPoints: number;
    [key: string]: unknown;
  };
  /** Defesas ajustáveis pelo usuário (pontos investidos) */
  defenses?: import("@/modules/character-defense/domain/types").CharacterDefenseValues;
  customDescriptors: string[];
  /** Opaque provenance from a portable pack; not consumed by the rules engine. */
  packExtensionsJson?: string;
  folderId?: string;
}

export interface Folder {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  parentId?: string | null;
  adminHidden?: boolean;
}

export type CharacterData = Omit<CharacterDocument, "id" | "cardAppearance">;

export type UpdateResult =
  | { success: true; newVersion: number }
  | { success: false; conflict: CharacterDocument };
