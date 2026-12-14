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

  it("opts in to decoration without changing the authoritative heading, level, or actions", () => {
    const markup = renderToStaticMarkup(
      <CharacterCardSurface {...props} previewFrame="corsair" hidden>
        <button type="button">Ação do cartão</button>
      </CharacterCardSurface>,
    );
    expect(markup).toContain('data-character-card-frame="corsair"');
    expect(markup).toContain('data-character-card-hidden="true"');
    expect(markup).toContain(">Corsária fictícia</h3>");
    expect(markup).toContain("Nível de poder 12");
    expect(markup).toContain('<button type="button">Ação do cartão</button>');
  });
});
