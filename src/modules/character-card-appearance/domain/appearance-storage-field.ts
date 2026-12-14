/** Owned exclusively by the explicit appearance save/reset path. */
export const CARD_APPEARANCE_FIELD = "cardAppearance";
export const LOCAL_APPEARANCE_EPOCH = "localAppearanceEpoch";
export const PRIVATE_CHARACTER_APPEARANCES = "privateCharacterAppearances";

/** Generic field paths and object inputs cannot supply the appearance. */
export function isAppearanceStorageField(key: string): boolean {
  return [CARD_APPEARANCE_FIELD, LOCAL_APPEARANCE_EPOCH].some((field) => key === field || key.startsWith(field + "."));
}

type AppearanceField = typeof CARD_APPEARANCE_FIELD | typeof LOCAL_APPEARANCE_EPOCH;
type AppearanceFieldPath = AppearanceField | `${AppearanceField}.${string}`;

type WithoutAppearance<T> = string extends keyof T ? T : Omit<T, AppearanceFieldPath>;

export function withoutUntrustedAppearance<T extends object>(fields: T): WithoutAppearance<T> {
  return Object.fromEntries(
    Object.entries(fields).filter(([key]) => !isAppearanceStorageField(key)),
  ) as WithoutAppearance<T>;
}
