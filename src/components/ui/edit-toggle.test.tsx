/**
 * @vitest-environment jsdom
 */
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...originalNavigator,
      userAgent: "Node.js/26",
      get locks() {
        return originalNavigator.locks;
      },
    },
    configurable: true,
  });
});
import { EditToggle } from "./edit-toggle";

describe("EditToggle", () => {
  it("locked state uses a pencil and editable state uses an open lock", () => {
    const { rerender } = render(
      <EditToggle isActive={false} onToggle={vi.fn()} />,
    );

    const lockedButton = screen.getByRole("button");
    const lockedIcon = lockedButton.querySelector("svg");
    expect(lockedIcon?.getAttribute("class")).toContain("lucide-pencil");

    rerender(<EditToggle isActive={true} onToggle={vi.fn()} />);
    const editableButton = screen.getByRole("button");
    const editableIcon = editableButton.querySelector("svg");
    expect(editableIcon?.getAttribute("class")).toContain("lucide-lock-open");
  });
});
