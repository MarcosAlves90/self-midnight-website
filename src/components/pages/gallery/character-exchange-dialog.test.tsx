import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? <>{children}</> : null,
  DialogContent: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogDescription: ({ children }: { children: ReactNode }) => (
    <p>{children}</p>
  ),
  DialogFooter: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogHeader: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
}));

import { CharacterExchangeDialog } from "./character-exchange-dialog";

describe("CharacterExchangeDialog", () => {
  it("offers file upload, code paste, validation summary, and AI template download", () => {
    const markup = renderToStaticMarkup(
      <CharacterExchangeDialog
        open
        folders={[]}
        onOpenChange={vi.fn()}
        onImport={vi.fn()}
      />,
    );

    expect(markup).toContain('type="file"');
    expect(markup).toContain('accept=".json,application/json"');
    expect(markup).toContain("Colar código");
    expect(markup).toContain("Baixar modelo para IA");
    expect(markup).toContain("Importar fichas");
  });

  it("does not expose import confirmation before the source is valid", () => {
    const markup = renderToStaticMarkup(
      <CharacterExchangeDialog
        open
        folders={[]}
        onOpenChange={vi.fn()}
        onImport={vi.fn()}
      />,
    );

    expect(markup).not.toContain('data-import-ready="true"');
  });
});
