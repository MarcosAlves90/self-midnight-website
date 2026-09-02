import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { GalleryActions } from "./gallery-actions";

describe("GalleryActions", () => {
  it("offers gallery import, export, and the AI template download", () => {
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

    expect(markup).toContain("Importar fichas");
    expect(markup).toContain("Exportar galeria");
    expect(markup).toContain("Baixar modelo para IA");
  });
});
