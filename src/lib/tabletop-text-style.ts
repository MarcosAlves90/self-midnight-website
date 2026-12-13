export const tabletopFontSizes = [12, 14, 16, 18, 20, 24, 28, 32] as const;
export const defaultTabletopFontSize = 16;
export const tabletopTextAlignments = ["left", "center", "right"] as const;
export type TabletopTextAlignment = typeof tabletopTextAlignments[number];
export type TabletopLabelStyle = {
  fontSize: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  align?: TabletopTextAlignment;
};

export function isTabletopFontSize(value: unknown): value is number {
  return tabletopFontSizes.some((size) => value === size);
}

export function parseTabletopLabelStyle(value: unknown): TabletopLabelStyle | null {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some((key) => !["fontSize", "color", "bold", "italic", "align"].includes(key))) return null;
  const { fontSize, color, bold, italic, align } = value as Record<string, unknown>;
  if (!isTabletopFontSize(fontSize) ||
      (color !== undefined && (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color))) ||
      (bold !== undefined && typeof bold !== "boolean") ||
      (italic !== undefined && typeof italic !== "boolean")) return null;
  const alignment = tabletopTextAlignments.find((item) => item === align);
  if (align !== undefined && !alignment) return null;
  return { fontSize, ...(typeof color === "string" ? { color: color.toLowerCase() } : {}),
    ...(bold ? { bold: true } : {}), ...(italic ? { italic: true } : {}),
    ...(alignment && alignment !== "left" ? { align: alignment } : {}) };
}

export function tabletopTextPresentation(style?: TabletopLabelStyle) {
  return {
    ...(style?.color ? { color: style.color } : {}),
    ...(style?.bold ? { fontWeight: 700 } : {}),
    ...(style?.italic ? { fontStyle: "italic" } : {}),
    ...(style?.align ? { textAlign: style.align } : {}),
  };
}

export function parseTabletopPlainText(value: unknown, maxLength: number, allowEmpty = false): string | null {
  if (typeof value !== "string" || value.length > maxLength) return null;
  const text = value.replace(/\r\n?/g, "\n").trim();
  if ((!text && !allowEmpty) || /[\x00-\x08\x0b-\x1f\x7f]/.test(text)) return null;
  return text;
}

export function equalTabletopLabelStyle(a: TabletopLabelStyle | undefined, b: TabletopLabelStyle | undefined) {
  return a?.fontSize === b?.fontSize && a?.color === b?.color &&
    !!a?.bold === !!b?.bold && !!a?.italic === !!b?.italic &&
    (a?.align ?? "left") === (b?.align ?? "left");
}

/** Font size is expressed at the tabletop's standard 64 px cell. */
export function tabletopFontPixels(fontSize: number, cellSize: number) {
  return Math.max(10, Math.min(64, fontSize * cellSize / 64));
}
