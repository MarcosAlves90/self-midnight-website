import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { useIsMobileMock } = vi.hoisted(() => ({
  useIsMobileMock: vi.fn(),
}));

vi.mock("@/hooks/use-mobile", () => ({
  useIsMobile: useIsMobileMock,
}));

vi.mock("@/components/ui/sheet", () => ({
  Sheet: ({ children, modal }: { children: ReactNode; modal?: boolean }) => (
    <div data-modal={modal === undefined ? "undefined" : String(modal)}>
      {children}
    </div>
  ),
  SheetContent: ({
    children,
    className,
    forceMount,
    ...props
  }: {
    children: ReactNode;
    className?: string;
    forceMount?: boolean;
    side?: string;
  }) => (
    <div
      {...props}
      className={className}
      data-force-mount={forceMount ? "true" : "false"}
    >
      {forceMount ? children : null}
    </div>
  ),
  SheetDescription: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
  SheetHeader: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SheetTitle: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

import { Sidebar, SidebarProvider } from "@/components/ui/sidebar";

function renderSidebar() {
  return renderToStaticMarkup(
    <SidebarProvider>
      <Sidebar>
        <span data-testid="sidebar-child">Sidebar content</span>
      </Sidebar>
    </SidebarProvider>,
  );
}

describe("mobile sidebar performance contract", () => {
  beforeEach(() => {
    useIsMobileMock.mockReset();
  });

  it("does not mount the desktop subtree before mobile detection resolves", () => {
    useIsMobileMock.mockReturnValue(undefined);

    expect(renderSidebar()).not.toContain("sidebar-child");
  });

  it("keeps mobile content mounted and uses a short transition", () => {
    useIsMobileMock.mockReturnValue(true);

    const markup = renderSidebar();

    expect(markup).toContain('data-force-mount="true"');
    expect(markup).toContain('data-modal="false"');
    expect(markup).toContain("sidebar-child");
    expect(markup).toContain("data-[state=closed]:hidden");
    expect(markup).toContain("data-[state=open]:duration-200");
    expect(markup).not.toContain("data-[state=open]:duration-500");
  });
});
