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
  it("offers an optional character image and associates the required fields with their labels", () => {
    const markup = renderToStaticMarkup(
      <NewCharacterDialog open onOpenChange={vi.fn()} />,
    );

    expect(markup).toContain("Adicionar imagem (opcional)");
    expect(markup).toMatch(
      /<input\b(?=[^>]*type="file")(?=[^>]*accept="image\/\*")(?![^>]*\brequired\b)[^>]*>/,
    );
    for (const label of ["Nome do personagem", "Codinome"]) {
      const id = [
        ...markup.matchAll(/<label\b[^>]*for="([^"]+)"[^>]*>([^<]+)<\/label>/g),
      ].find((match) => match[2] === label)?.[1];
      expect(id).toBeTruthy();
      const field = [...markup.matchAll(/<input\b[^>]*>/g)].find((match) =>
        match[0].includes(`id="${id}"`),
      );
      expect(field?.[0]).toMatch(/\brequired\b/);
    }
  });

  it("offers a single submit action without the fake status and reference footer", () => {
    const markup = renderToStaticMarkup(
      <NewCharacterDialog open onOpenChange={vi.fn()} />,
    );

    expect(markup.match(/type="submit"/g)).toHaveLength(1);
    expect(markup).toContain("Criar ficha");
    expect(markup).not.toContain("Status:");
    expect(markup).not.toContain("Ref:");
  });
});
