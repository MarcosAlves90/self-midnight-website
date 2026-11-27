/** Deluxe Hero's Handbook, p. 138. The native language is not included. */
export function getAdditionalLanguageCapacity(ranks: number): number {
  return Number.isInteger(ranks) && ranks > 0 ? 2 ** (ranks - 1) : 0;
}

export function getLanguageSelectionKey(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
}

export function isLanguageSelectionList(value: unknown): value is string[] {
  return Array.isArray(value) &&
    value.every((name) => typeof name === "string" && getLanguageSelectionKey(name) !== "");
}
