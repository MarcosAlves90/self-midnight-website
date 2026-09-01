import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardPageSkeleton } from "./dashboard-page-skeleton";

describe("DashboardPageSkeleton", () => {
  it("renders an accessible, non-empty page loading state", () => {
    const markup = renderToStaticMarkup(<DashboardPageSkeleton />);

    expect(markup).toContain('aria-label="Carregando página"');
    expect((markup.match(/data-slot="skeleton"/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });
});
