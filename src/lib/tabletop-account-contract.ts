export interface TabletopAccount {
  userId: string;
  displayName: string;
  identifier: string;
  member: boolean;
}

export interface TabletopAccountDirectory {
  accounts: TabletopAccount[];
  nextCursor?: string;
}

export interface TabletopAccountSheet {
  userId: string;
  displayName: string;
  identifier: string;
  characterId: string;
  label: string;
  portrait?: string;
}

export interface TabletopSheetCatalog {
  sheets: TabletopAccountSheet[];
  nextCursor?: string;
}

export interface TabletopAccountSheetView extends TabletopAccountSheet {
  powerLevel: number;
  attributes: { label: string; rank: number }[];
  skills: { label: string; rank: number }[];
  defenses: { label: string; rank: number }[];
  powers: string[];
  advantages: string[];
}
