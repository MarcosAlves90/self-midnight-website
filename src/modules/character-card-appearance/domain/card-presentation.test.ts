import { describe, expect, it } from "vitest";
import { CARD_FRAME_IDS, type CardTemplateV1 } from "./card-template";
import { CARD_FRAME_LABELS, isPilotFrame, resolvePilotCardPresentation } from "./card-presentation";

const template: CardTemplateV1 = {
  version: 1, name: "Fictício", frame: "corsair", accent: { mode: "favorite" },
  layout: "classic", portrait: { fit: "cover" }, ornaments: [],
};

describe("card presentation pilot", () => {
  it("names every format frame without activating unapproved ones", () => {
    expect(Object.keys(CARD_FRAME_LABELS).sort()).toEqual([...CARD_FRAME_IDS].sort());
    expect(CARD_FRAME_IDS.filter(isPilotFrame)).toEqual(["corsair", "modern"]);
    for (const frame of CARD_FRAME_IDS.filter((id) => !isPilotFrame(id))) {
      expect(resolvePilotCardPresentation({ ...template, frame })).toBeNull();
    }
    expect(resolvePilotCardPresentation({ ...template, layout: "title-bottom", portrait: { fit: "contain" } }))
      .toMatchObject({ layout: "title-bottom", portraitFit: "contain" });
  });

  it("distinguishes preset, favorite, and custom without replacing the sheet color", () => {
    const favorite = "#415cac";
    expect(resolvePilotCardPresentation(template, favorite)?.accentColor).toBe(favorite);
    expect(resolvePilotCardPresentation({ ...template, accent: { mode: "preset" } }, favorite)?.accentColor).toBe("#9b7549");
    expect(resolvePilotCardPresentation({ ...template, frame: "modern", accent: { mode: "preset" } }, favorite)?.accentColor).toBeUndefined();
    expect(resolvePilotCardPresentation({ ...template, accent: { mode: "custom", value: "#112233" } }, favorite)?.accentColor).toBe("#112233");
    expect(template.accent.mode).toBe("favorite");
  });
});
