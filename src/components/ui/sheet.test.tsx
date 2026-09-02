import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

type PrimitiveProps = {
  children?: ReactNode;
  className?: string;
  forceMount?: boolean;
};

vi.mock("@radix-ui/react-dialog", () => ({
  Close: ({ children, ...props }: PrimitiveProps) => (
    <button {...props}>{children}</button>
  ),
  Content: ({ children, forceMount, ...props }: PrimitiveProps) => (
    <section
      {...props}
      data-force-mount={forceMount ? "true" : "false"}
      data-testid="content"
    >
      {children}
    </section>
  ),
  Overlay: ({ children, forceMount, ...props }: PrimitiveProps) => (
    <div
      {...props}
      data-force-mount={forceMount ? "true" : "false"}
      data-testid="overlay"
    >
      {children}
    </div>
  ),
  Portal: ({ children, forceMount }: PrimitiveProps) => (
    <div data-force-mount={forceMount ? "true" : "false"} data-testid="portal">
      {children}
    </div>
  ),
  Root: ({ children }: PrimitiveProps) => <>{children}</>,
  Trigger: ({ children }: PrimitiveProps) => <>{children}</>,
}));

import { SheetContent } from "./sheet";

describe("SheetContent", () => {
  it("keeps the portal mounted without leaving a closed overlay interactive", () => {
    const markup = renderToStaticMarkup(
      <SheetContent forceMount>
        <span>Persistent content</span>
      </SheetContent>,
    );

    expect(markup).toContain('data-testid="portal"');
    expect(markup).toContain('data-force-mount="true"');
    expect(markup).toContain('data-testid="content"');
    expect(markup).toContain("data-[state=closed]:!pointer-events-none");
  });
});
