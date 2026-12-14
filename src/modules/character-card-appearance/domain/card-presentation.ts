import type { CardFrameId, CardTemplateV1 } from "./card-template";

/** All names are static UI copy. An ID in the format does not make its artwork shippable. */
export const CARD_FRAME_LABELS = {
  egypt: "Egito Antigo",
  victorian: "Vitoriano",
  corsair: "Corsário",
  norse: "Nórdico",
  mesozoic: "Mesozoico",
  medieval: "Medieval",
  mafia: "Máfia",
  western: "Faroeste",
  cyberpunk: "Cyberpunk",
  modern: "Contemporâneo",
  samurai: "Samurai",
  primitive: "Primitivo",
  glacial: "Glacial",
} as const satisfies Record<CardFrameId, string>;

export const PILOT_FRAME_IDS = ["modern", "corsair"] as const;
type PilotFrameId = (typeof PILOT_FRAME_IDS)[number];

const PRESET_ACCENTS: Readonly<Record<PilotFrameId, string | undefined>> = {
  modern: undefined, // Existing system/theme fallback, independent of the sheet's favorite color.
  corsair: "#9b7549",
};

export function isPilotFrame(value: unknown): value is PilotFrameId {
  return PILOT_FRAME_IDS.some((frame) => frame === value);
}

export type CardPresentation = {
  frame: PilotFrameId;
  accentColor?: string;
  layout: CardTemplateV1["layout"];
  portraitFit: CardTemplateV1["portrait"]["fit"];
  ornaments: Readonly<CardTemplateV1["ornaments"]>;
};

/** Accept only successfully decoded templates. Return null for unimplemented combinations. */
export function resolvePilotCardPresentation(
  template: CardTemplateV1,
  favoriteColor?: string,
): CardPresentation | null {
  if (!isPilotFrame(template.frame)) return null;
  const accentColor = template.accent.mode === "favorite"
    ? favoriteColor
    : template.accent.mode === "preset" ? PRESET_ACCENTS[template.frame] : template.accent.value;
  return { frame: template.frame, accentColor, layout: template.layout,
    portraitFit: template.portrait.fit, ornaments: template.ornaments };
}
