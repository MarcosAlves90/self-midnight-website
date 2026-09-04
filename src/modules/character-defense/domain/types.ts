import type { SessionState } from "../../session-state";

export const CHARACTER_DEFENSE_IDS = [
  "aparar",
  "esquiva",
  "fortitude",
  "resistencia",
  "vontade",
] as const;

export type CharacterDefenseId = (typeof CHARACTER_DEFENSE_IDS)[number];

export interface CharacterDefenseProjectionInput {
  attributes: readonly { id: string; value: number }[];
  defenses?: Partial<Record<CharacterDefenseId, number>>;
  session?: SessionState;
  participantId?: string;
}

export interface ProjectedCharacterDefense {
  id: CharacterDefenseId;
  attributeId: string;
  base: number;
  invested: number;
  weakened: number;
  total: number;
}

export type CharacterDefenseProjection = Readonly<
  Record<CharacterDefenseId, ProjectedCharacterDefense>
>;
