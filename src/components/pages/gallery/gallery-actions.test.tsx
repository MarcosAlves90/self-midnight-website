import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/ui/dropdown-menu", () => {
  const Root = ({ children }: { children: ReactNode }) => <div>{children}</div>;
  const Item = ({ children }: { children: ReactNode }) => <div>{children}</div>;
  const Content = ({
    children,
    ...props
  }: { children: ReactNode } & Record<string, unknown>) => (
    <div {...props}>{children}</div>
  );

  return {
    DropdownMenu: Root,
    DropdownMenuTrigger: Root,
    DropdownMenuContent: Content,
    DropdownMenuLabel: Item,
    DropdownMenuItem: Item,
    DropdownMenuSeparator: () => <hr />,
  };
});

import { GalleryActions } from "./gallery-actions";

describe("GalleryActions", () => {
  it("groups gallery exchange actions inside one tools menu", () => {
    const markup = renderToStaticMarkup(
      <GalleryActions
        isAdminMode={false}
        targetUserId={null}
        onNewFolder={vi.fn()}
        onNewCharacter={vi.fn()}
        onImport={vi.fn()}
        onExport={vi.fn()}
        onDownloadTemplate={vi.fn()}
      />,
    );

    expect(markup).toContain("Ferramentas");
    expect(markup).toContain("data-gallery-tools-menu");
    expect(markup).toContain("Importar fichas");
    expect(markup).toContain("Exportar galeria");
    expect(markup).toContain("Baixar modelo para IA");
  });
});
