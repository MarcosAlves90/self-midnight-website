import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GridSkeleton } from "./gallery-skeleton";

const styles = readFileSync(
  new URL("./character-card.module.css", import.meta.url),
  "utf8",
);

describe("Gallery loading grid", () => {
  it("keeps the loaded grid's columns without reserving multiple rows", () => {
    const markup = renderToStaticMarkup(<GridSkeleton />);
    expect(markup).toContain('aria-label="Carregando fichas"');
    expect(markup).toContain("galleryGrid");
    expect(markup).toContain("galleryLoadingGrid");
    expect(markup.match(/data-character-card-skeleton/g)).toHaveLength(4);
    expect(styles).toMatch(
      /\.galleryLoadingGrid\s*\{[^}]*grid-template-rows:\s*auto;[^}]*grid-auto-rows:\s*0;[^}]*row-gap:\s*0;[^}]*overflow:\s*clip;/,
    );
  });
});
