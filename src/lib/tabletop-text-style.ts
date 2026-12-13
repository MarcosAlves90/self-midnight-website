export const tabletopFontSizes = [12, 14, 16, 18, 20, 24, 28, 32] as const;
export const defaultTabletopFontSize = 16;
export type TabletopLabelStyle = { fontSize: number; color?: string };

export function isTabletopFontSize(value: unknown): value is number {
  return tabletopFontSizes.some((size) => value === size);
}

export function parseTabletopLabelStyle(value: unknown): TabletopLabelStyle | null {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some((key) => key !== "fontSize" && key !== "color")) return null;
  const { fontSize, color } = value as Record<string, unknown>;
  if (!isTabletopFontSize(fontSize)) return null;
  if (color === undefined) return { fontSize };
  return typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color)
    ? { fontSize, color: color.toLowerCase() } : null;
}

export function parseTabletopPlainText(value: unknown, maxLength: number, allowEmpty = false): string | null {
  if (typeof value !== "string" || value.length > maxLength) return null;
  const text = value.replace(/\r\n?/g, "\n").trim();
  if ((!text && !allowEmpty) || /[\x00-\x08\x0b-\x1f\x7f]/.test(text)) return null;
  return text;
}

export function equalTabletopLabelStyle(a: TabletopLabelStyle | undefined, b: TabletopLabelStyle | undefined) {
  return a?.fontSize === b?.fontSize && a?.color === b?.color;
}

/** Font size is expressed at the tabletop's standard 64 px cell. */
export function tabletopFontPixels(fontSize: number, cellSize: number) {
  return Math.max(10, Math.min(64, fontSize * cellSize / 64));
}
