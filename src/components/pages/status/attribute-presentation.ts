import type { CSSProperties } from "react";

// AttributeCard's existing palette. The visible attribute name/abbreviation
// remains the primary cue; Status rows may opt into these same accents.
const ATTRIBUTE_ACCENTS = new Map([
  ["red", "#ef6476"],
  ["green", "#45bb83"],
  ["amber", "#e9954d"],
  ["yellow", "#e4c759"],
  ["maroon", "#af526c"],
  ["blue", "#5caafb"],
  ["indigo", "#8792ff"],
  ["purple", "#be83ef"],
]);

export const ATTRIBUTE_TINT = "bg-(--attribute-tint)";

export function attributeAccentStyle(color?: string) {
  return {
    "--attribute-accent": ATTRIBUTE_ACCENTS.get(color ?? "") ?? "var(--muted-foreground)",
    "--attribute-tint": "color-mix(in oklab, var(--attribute-accent) 8%, var(--background))",
  } as CSSProperties;
}
