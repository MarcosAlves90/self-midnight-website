import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/contexts/AdminContext", () => ({
  useAdmin: () => ({ activeContextId: "user-1" }),
}));

vi.mock("@/hooks/use-character-persistence", () => ({
  useCharacterPersistence: () => ({
    createCharacter: vi.fn(),
    selectCharacter: vi.fn(),
  }),
}));

vi.mock("@/components/ui/dialog", () => ({
  Dialog: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? <>{children}</> : null,
  DialogContent: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogDescription: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogHeader: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  DialogTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
}));

import { NewCharacterDialog } from "./new-character-dialog";

describe("NewCharacterDialog", () => {
  it("offers an optional character image in the mugshot area", () => {
    const markup = renderToStaticMarkup(
      <NewCharacterDialog open onOpenChange={vi.fn()} />,
    );

    expect(markup).toContain('type="file"');
    expect(markup).toContain('accept="image/*"');
    expect(markup).toContain("Aguardando Imagem");
  });

  it("renders the status and reference footer only once", () => {
    const markup = renderToStaticMarkup(
      <NewCharacterDialog open onOpenChange={vi.fn()} />,
    );

    expect(markup.match(/Status:/g)).toHaveLength(1);
    expect(markup.match(/Ref:/g)).toHaveLength(1);
  });
});
