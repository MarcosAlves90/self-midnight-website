/** Owned exclusively by the explicit appearance save/reset path. */
export const CARD_APPEARANCE_FIELD = "cardAppearance";
export const PRIVATE_CHARACTER_APPEARANCES = "privateCharacterAppearances";

/** Generic field paths and object inputs cannot supply the appearance. */
export function isAppearanceStorageField(key: string): boolean {
  return key === CARD_APPEARANCE_FIELD || key.startsWith(CARD_APPEARANCE_FIELD + ".");
}

type AppearanceFieldPath = typeof CARD_APPEARANCE_FIELD | `${typeof CARD_APPEARANCE_FIELD}.${string}`;

type WithoutAppearance<T> = string extends keyof T ? T : Omit<T, AppearanceFieldPath>;

export function withoutUntrustedAppearance<T extends object>(fields: T): WithoutAppearance<T> {
  return Object.fromEntries(
    Object.entries(fields).filter(([key]) => !isAppearanceStorageField(key)),
  ) as WithoutAppearance<T>;
}
