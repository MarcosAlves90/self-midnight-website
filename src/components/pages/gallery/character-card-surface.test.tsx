import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CharacterCardSurface } from "./character-card-surface";

const props = {
  heroName: "Corsária fictícia",
  civilName: "Pessoa de teste",
  powerLevel: 12,
  favoriteColor: "#415cac",
};

describe("native card appearance preview", () => {
  it("uses the identical existing modern markup for omitted or modern preview", () => {
    const current = renderToStaticMarkup(<CharacterCardSurface {...props} />);
    expect(renderToStaticMarkup(<CharacterCardSurface {...props} previewFrame="modern" />)).toBe(current);
    expect(current).not.toContain("data-character-card-frame");
  });

  it.each(["egypt", "glacial"] as const)("adds only an art selector to the visible %s review card markup", (frame) => {
    const control = <button type="button">Ação do cartão</button>;
    const modern = renderToStaticMarkup(<CharacterCardSurface {...props}>{control}</CharacterCardSurface>);
    const proposal = renderToStaticMarkup(<CharacterCardSurface {...props} previewFrame={frame}>{control}</CharacterCardSurface>);
    const selector = `data-character-card-frame="${frame}"`;
    expect(proposal).toContain(selector);
    expect(proposal.replace(" " + selector, "")).toBe(modern);
  });

  it.each(["corsair", "egypt", "glacial"] as const)("opts in to %s without changing the authoritative heading, level, or actions", (frame) => {
    const markup = renderToStaticMarkup(
      <CharacterCardSurface {...props} previewFrame={frame} hidden>
        <button type="button">Ação do cartão</button>
      </CharacterCardSurface>,
    );
    expect(markup).toContain(`data-character-card-frame="${frame}"`);
    expect(markup).toContain('data-character-card-hidden="true"');
    expect(markup).toContain(">Corsária fictícia</h3>");
    expect(markup).toContain("Nível de poder 12");
    expect(markup).toContain('<button type="button">Ação do cartão</button>');
  });
});

describe("isolated ornament strip", () => {
  it("keeps trusted portrait and footer outside the inert ornament strip", () => {
    const markup = renderToStaticMarkup(
      <CharacterCardSurface {...props} hidden previewPresentation={{
        frame: "corsair", accentColor: "#9b7549", layout: "classic", portraitFit: "cover",
        ornaments: [
          { type: "gradient", direction: "right", from: "#cd1234", to: "#dbab89", x: 0, y: 0, width: 100, height: 100, opacity: 1 },
          { type: "motif", motif: "compass", color: "#af8758", x: 42, y: 5, width: 16, height: 90, opacity: 1 },
          { type: "shape", shape: "rect", color: "#123456", x: 0, y: 0, width: 100, height: 100, opacity: 0 },
        ],
      }}><button type="button">Ação do cartão</button></CharacterCardSurface>,
    );
    expect(markup).toContain('data-character-card-hidden="true"');
    expect(markup).toContain('data-card-ornaments="true" aria-hidden="true"');
    expect(markup).toContain("linear-gradient(90deg, #cd1234, #dbab89)");
    expect(markup).toContain('preserveAspectRatio="none" focusable="false"');
    expect(markup).not.toContain("#123456");
    expect(markup.indexOf("data-character-portrait-heading")).toBeLessThan(markup.indexOf("data-card-ornaments"));
    expect(markup.indexOf("data-card-ornaments")).toBeLessThan(markup.indexOf("data-character-card-footer"));
    expect(markup).toContain(">Ação do cartão</button>");
  });

  it.each(["title-top", "title-bottom"] as const)("places the same authoritative heading in the %s slot", (layout) => {
    const markup = renderToStaticMarkup(
      <CharacterCardSurface {...props} profileImage="/card-preview-portrait.svg" imagePosition={0}
        previewPresentation={{ frame: "modern", layout, portraitFit: "contain", ornaments: [] }}
      />,
    );
    const headingAt = markup.indexOf("data-character-portrait-heading");
    const portraitAt = markup.indexOf('data-character-portrait="true"');
    expect(headingAt).toBeGreaterThan(-1);
    expect(portraitAt).toBeGreaterThan(-1);
    expect(headingAt < portraitAt).toBe(layout === "title-top");
    expect(markup.match(/data-character-portrait-heading/g)).toHaveLength(1);
    expect(markup).toContain("object-contain");
    expect(markup).toContain("object-position:center 0%");
    expect(markup).toContain("Nível de poder 12");
  });

  it("does not reserve space or change default markup for a transparent modern decoration", () => {
    const defaultCard = renderToStaticMarkup(<CharacterCardSurface {...props} />);
    expect(renderToStaticMarkup(<CharacterCardSurface {...props} previewPresentation={{
      frame: "modern", accentColor: props.favoriteColor, layout: "classic", portraitFit: "cover",
      ornaments: [{ type: "shape", shape: "line", color: "#ffffff", x: 0, y: 0, width: 100, height: 100, opacity: 0 }],
    }} />)).toBe(defaultCard);
  });
});
