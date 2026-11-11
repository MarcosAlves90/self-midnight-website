import { lazy } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  GalleryDialogBoundary,
  GalleryDialogSkeleton,
} from "./gallery-dialog-boundary";

const PendingDialog = lazy(() => new Promise(() => {}));

describe("GalleryDialogSkeleton", () => {
  it("renders an accessible loading surface while the new character dialog loads", () => {
    const markup = renderToStaticMarkup(
      <GalleryDialogSkeleton label="Carregando nova ficha" />,
    );

    expect(markup).toContain('aria-label="Carregando nova ficha"');
    expect(
      (markup.match(/data-slot="skeleton"/g) ?? []).length,
    ).toBeGreaterThanOrEqual(3);
  });

  it("uses the loading surface when a dialog suspends", () => {
    const markup = renderToStaticMarkup(
      <GalleryDialogBoundary label="Carregando nova ficha">
        <PendingDialog />
      </GalleryDialogBoundary>,
    );

    expect(markup).toContain('aria-label="Carregando nova ficha"');
  });
});
