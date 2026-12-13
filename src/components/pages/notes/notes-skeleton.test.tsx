import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { NotesSkeleton } from "./notes-skeleton";

describe("NotesSkeleton", () => {
  it("renders one loading state with a stable page title and no interactive controls", () => {
    const markup = renderToStaticMarkup(<NotesSkeleton />);

    expect(markup).toContain('aria-label="Carregando anotações"');
    expect(
      markup.match(/role="status" aria-label="Carregando anotações"/g) ?? [],
    ).toHaveLength(1);
    expect(markup).toContain(">Anotações</h1>");
    const controls = markup.match(/<(?:button|input)\b[^>]*>/g) ?? [];
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) expect(control).toMatch(/\bdisabled/);
    expect(
      (markup.match(/data-slot="skeleton"/g) ?? []).length,
    ).toBeGreaterThan(0);
  });
  it("preserves a name that already passed the character boundary", () => {
    expect(
      renderToStaticMarkup(
        <NotesSkeleton characterName="Personagem sintético" />,
      ),
    ).toContain("Notas de Personagem sintético");
    expect(renderToStaticMarkup(<NotesSkeleton />)).not.toContain(
      "Personagem sintético",
    );
  });
});
