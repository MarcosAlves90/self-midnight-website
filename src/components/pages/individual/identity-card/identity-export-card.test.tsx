import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IdentityCardPreview } from "./identity-card-preview";
import { IdentityExportCard } from "./identity-export-card";

const identity = {
  heroName: " Sentinela ",
  name: "Ana Costa",
  favoriteColor: "#3465b0",
  imagePosition: 0,
  profileImage: "",
};

describe("IdentityExportCard", () => {
  it("renders the same foil card as the preview, including the accent, names, and power level", () => {
    const preview = renderToStaticMarkup(
      <IdentityCardPreview identity={identity} powerLevel={12} />,
    );
    const exported = renderToStaticMarkup(
      <IdentityExportCard cardRef={null} identity={identity} powerLevel={12} />,
    );

    expect(exported).toContain(preview);
    expect(exported).toContain("data-character-card-surface");
    expect(exported).toContain("--character-card-accent:#3465b0");
    expect(exported).toContain(">Sentinela</h2>");
    expect(exported).toContain("Ana Costa");
    expect(exported).toContain("Nível de poder 12");
    expect(exported).toContain('data-portrait-kind="fallback"');
    expect(exported).not.toMatch(/<(?:button|input)\b|Adicionar retrato/);
  });

  it("loads the portrait eagerly for offscreen capture and keeps a zero-percent crop position", () => {
    const exported = renderToStaticMarkup(
      <IdentityExportCard
        cardRef={null}
        identity={{ ...identity, heroName: " ", profileImage: "/portrait.png" }}
        powerLevel={9}
      />,
    );
    expect(exported).toContain('data-portrait-kind="photo"');
    expect(exported).toContain('loading="eager"');
    expect(exported).toContain("object-position:center 0%");
    expect(exported).toContain(">Ana Costa</h2>");
  });
});
