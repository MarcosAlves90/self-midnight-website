/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from "@testing-library/react";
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
  it("locked state shows a closed lock and editable state shows an open lock", () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      <EditToggle isActive={false} onToggle={onToggle} />,
    );

    const lockedButton = screen.getByRole("button");
    const lockedIcon = lockedButton.querySelector("svg");
    expect(lockedIcon?.getAttribute("class")).toContain("lucide-lock");
    fireEvent.click(lockedButton);

    rerender(<EditToggle isActive={true} onToggle={onToggle} />);
    const editableButton = screen.getByRole("button");
    const editableIcon = editableButton.querySelector("svg");
    expect(editableIcon?.getAttribute("class")).toContain("lucide-lock-open");
    fireEvent.click(editableButton);

    expect(onToggle).toHaveBeenCalledTimes(2);
  });
});
