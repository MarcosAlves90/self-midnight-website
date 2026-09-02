import type {
  CharacterData,
  IdentityData,
} from "@/lib/types/character";
import type { Power } from "@/modules/powers/domain/types";
import {
  CHARACTER_PACK_FORMAT,
  CURRENT_CHARACTER_PACK_VERSION,
} from "./constants";

export type CharacterImportFields = Omit<
  CharacterData,
  "userId" | "createdAt" | "updatedAt" | "version" | "adminHidden" | "folderId"
>;

export interface PortableFolder {
  key: string;
  name: string;
  parentKey: string | null;
}

export interface PortableSkill {
  id: string;
  value: number;
  others: number;
  parentId?: string;
  specialization?: string;
}

export interface PortableCharacter {
  folderKey?: string;
  identity: Omit<IdentityData, "complications"> & {
    complications: Array<{ name: string; description: string }>;
  };
  attributes: Record<string, number>;
  skills: PortableSkill[];
  powers: Power[];
  status: Record<string, unknown>;
  defenses?: Record<string, number>;
  customDescriptors: string[];
}

export interface CharacterPackGuideEntry {
  type: string;
  required?: boolean;
  description: string;
  example?: string;
  allowedValues?: string[];
  fields?: Record<string, CharacterPackGuideEntry>;
}

export interface CharacterPackAiGuide {
  role: string;
  objective: string;
  workflow: string[];
  rules: string[];
  fieldReference: Record<string, CharacterPackGuideEntry>;
  examples: Record<string, string>;
}

export interface CharacterPackMeta {
  title?: string;
  description?: string;
  template?: boolean;
  aiGuide?: CharacterPackAiGuide;
}

export interface CharacterPack {
  format: typeof CHARACTER_PACK_FORMAT;
  version: typeof CURRENT_CHARACTER_PACK_VERSION;
  meta?: CharacterPackMeta;
  folders: PortableFolder[];
  characters: PortableCharacter[];
  extensions?: Record<string, unknown>;
}

export interface CharacterImportPlan {
  folders: PortableFolder[];
  characters: Array<{
    folderKey?: string;
    data: CharacterImportFields;
  }>;
}

export interface CharacterImportResult {
  characterIds: string[];
  folderIds: Record<string, string>;
}
