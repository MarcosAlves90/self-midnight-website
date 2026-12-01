/**
 * @vitest-environment jsdom
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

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
const mock = vi.hoisted(() => ({
  history: "",
  updateIdentity: vi.fn(),
  markFieldDirty: vi.fn(),
}));
vi.mock("@/hooks/use-identity-field", () => ({
  useIdentityField: () => mock.history,
}));
vi.mock("@/contexts/IdentityContext", () => ({
  useIdentityActions: () => ({
    updateIdentity: mock.updateIdentity,
    markFieldDirty: mock.markFieldDirty,
  }),
}));

import { HistorySection } from "./history-section";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("inline story editor", () => {
  it("shows saved multiline history without a separate reading action", () => {
    const story = "First paragraph.\n\nFinal paragraph.";
    mock.history = story;
    render(<HistorySection />);

    const editor = screen.getByRole<HTMLTextAreaElement>("textbox", {
      name: "História do personagem",
    });
    expect(editor.value).toBe(story);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("persists edits made directly in the card", () => {
    mock.history = "";
    render(<HistorySection />);
    const editor = screen.getByRole("textbox", {
      name: "História do personagem",
    });
    const story = "A long new story.\n\nIts ending.";
    fireEvent.change(editor, { target: { value: story } });
    fireEvent.blur(editor);

    expect(mock.updateIdentity).toHaveBeenCalledWith("history", story);
  });
});
