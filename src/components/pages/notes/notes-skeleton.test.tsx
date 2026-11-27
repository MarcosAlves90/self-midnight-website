import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { NotesSkeleton } from "./notes-skeleton";

describe("NotesSkeleton", () => {
  it("renders one loading state with a stable page title and no interactive controls", () => {
    const markup = renderToStaticMarkup(<NotesSkeleton />);

    expect(markup).toContain('aria-label="Carregando anotações"');
    expect(markup).toContain("grid-cols-2");
    expect(
      markup.match(/role="status" aria-label="Carregando anotações"/g) ?? [],
    ).toHaveLength(1);
    expect(markup).toContain(">Anotações</h1>");
    expect(markup).not.toMatch(/<(?:button|input)\b/);
    expect(
      (markup.match(/data-slot="skeleton"/g) ?? []).length,
    ).toBeGreaterThan(0);
  });
});
