import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { NotesGridSkeleton } from "./notes-skeleton";

describe("NotesGridSkeleton", () => {
  it("renders only the content loading surface for the existing notes layout", () => {
    const markup = renderToStaticMarkup(<NotesGridSkeleton />);

    expect(markup).toContain('aria-label="Carregando anotações"');
    expect(markup).toContain("grid-cols-2");
    expect(
      (markup.match(/data-slot="skeleton"/g) ?? []).length,
    ).toBeGreaterThanOrEqual(20);
  });
});
