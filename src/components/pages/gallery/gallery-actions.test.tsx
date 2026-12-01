// @vitest-environment jsdom

import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      ...navigator,
      userAgent: "Node.js/26",
      get locks() {
        return navigator.locks;
      },
    },
  });
});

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

const props = {
  isAdminMode: false,
  targetUserId: null,
  onNewFolder: vi.fn(),
  onNewCharacter: vi.fn(),
  onImport: vi.fn(),
  onExport: vi.fn(),
  onDownloadTemplate: vi.fn(),
};

afterEach(cleanup);

describe("GalleryActions", () => {
  it("server-renders a stable tools placeholder without Radix IDs", () => {
    const markup = renderToStaticMarkup(<GalleryActions {...props} />);
    expect(markup).toContain("Ferramentas");
    expect(markup).toContain("disabled");
    expect(markup).not.toContain("data-gallery-tools-menu");
    expect(markup).not.toContain("radix-");
  });

  it("hydrates the placeholder and mounts the client exchange actions", () => {
    const container = document.createElement("div");
    container.innerHTML = renderToStaticMarkup(<GalleryActions {...props} />);
    document.body.appendChild(container);
    const onRecoverableError = vi.fn();
    render(<GalleryActions {...props} />, { container, hydrate: true, onRecoverableError });
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Abrir ferramentas da galeria" }).hasAttribute("disabled")).toBe(false);
    for (const action of ["Importar fichas", "Exportar galeria", "Baixar modelo para IA"]) {
      expect(screen.getByText(action)).toBeTruthy();
    }
  });
});
