import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard/personagem/status/character-1",
}));

vi.mock("./CharacterSheetRuntimeProvider", () => ({
  CharacterSheetRuntimeProvider: ({ children }: { children: ReactNode }) =>
    children,
}));

vi.mock("./StatusProviders", () => ({
  StatusProviders: ({ children }: { children: ReactNode }) => children,
}));

describe("DashboardRuntimeProviders", () => {
  it("uses one page-specific fallback while a sheet provider loads", async () => {
    const { DashboardRuntimeProviders } = await import(
      "./DashboardRuntimeProviders"
    );
    const markup = renderToStaticMarkup(
      <DashboardRuntimeProviders>
        <main>Conteúdo da página</main>
      </DashboardRuntimeProviders>,
    );

    expect(markup).not.toContain('aria-label="Carregando página"');
    expect(markup.match(/aria-label="Carregando status"/g)).toHaveLength(1);
  });
});
