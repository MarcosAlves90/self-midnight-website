// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => {
  if (typeof navigator.userAgent !== "string") {
    Object.defineProperty(navigator, "userAgent", {
      value: "inventory-test",
      configurable: true,
    });
  }
  const originals = {
    id: "first",
    userId: "owner",
    version: 4,
    assets: [],
    powers: [],
  };
  return {
    originals,
    current: originals,
    upload: vi.fn(),
    discard: vi.fn(),
    update: vi.fn(),
    select: vi.fn(),
  };
});

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "owner" } }),
}));

vi.mock("@/contexts/CharacterContext", () => ({
  useCharacter: () => ({
    selectedCharacter: fixture.current,
    setSelectedCharacter: fixture.select,
  }),
}));

vi.mock("@/contexts/CharacterSheetContext", () => ({
  useCharacterSheet: () => ({ isReady: true, isSyncing: false }),
}));

vi.mock("@/services/repository/lazy-character-repo", () => ({
  LazyCharacterRepository: class {
    updateCharacter = fixture.update;
  },
}));

vi.mock("./inventory-media", async (importOriginal) => {
  const original = await importOriginal<typeof import("./inventory-media")>();
  return {
    ...original,
    resolveInventoryImage: fixture.upload,
    cleanupInventoryMedia: fixture.discard,
  };
});

import Inventory from "./inventory";

beforeEach(() => {
  fixture.current = fixture.originals;
  vi.resetAllMocks();
});
afterEach(cleanup);

function submitNewItem() {
  fireEvent.click(screen.getByRole("button", { name: "Adicionar item" }));
  const dialog = within(screen.getByRole("dialog", { name: "Adicionar item" }));
  fireEvent.change(dialog.getByLabelText("Nome", { exact: true }), {
    target: { value: "Comunicador" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Adicionar item" }));
}

describe("inventory editor save lifecycle", () => {
  it("does not write to a different sheet when a deferred hosted upload completes", async () => {
    let complete!: (image: unknown) => void;
    fixture.upload.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    const ui = render(<Inventory />);
    submitNewItem();
    await waitFor(() => expect(fixture.upload).toHaveBeenCalledOnce());
    fixture.current = { ...fixture.originals, id: "second" };
    ui.rerender(<Inventory />);
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => {
      complete({
        image: {
          imageUrl: "https://example.com/item.png",
          managedUploadId: "trusted-id",
        },
        uploadedMediaId: "trusted-id",
      });
    });
    expect(fixture.update).not.toHaveBeenCalled();
    expect(fixture.select).not.toHaveBeenCalled();
    expect(fixture.discard).toHaveBeenCalledWith("trusted-id", false);
  });

  it("writes through the original character's revision rather than rebasing stale item data", async () => {
    fixture.upload.mockResolvedValue({ image: {} });
    fixture.update.mockResolvedValue({ success: false });
    render(<Inventory />);
    submitNewItem();
    await waitFor(() =>
      expect(fixture.update).toHaveBeenCalledWith(
        "first",
        { assets: [expect.objectContaining({ name: "Comunicador" })] },
        { baseVersion: 4 },
      ),
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "ficha foi atualizada",
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(fixture.select).not.toHaveBeenCalled();
  });
});
