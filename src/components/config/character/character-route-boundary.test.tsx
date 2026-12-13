// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CharacterRouteBoundary } from "./character-route-boundary";

const fixture = vi.hoisted(() => {
  if (typeof navigator.userAgent !== "string") {
    Object.defineProperty(navigator, "userAgent", {
      value: "route-loader-test",
      configurable: true,
    });
  }
  return {
    actor: { uid: "own" },
    admin: false,
    restored: true,
    active: "own",
    loading: false,
    selected: null as {
      id: string;
      userId: string;
      folderId?: string;
      adminHidden?: boolean;
    } | null,
    load: vi.fn(),
    folders: vi.fn(),
    select: vi.fn(),
  };
});
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: fixture.actor,
    isAdmin: fixture.admin,
    loading: fixture.loading,
  }),
}));
vi.mock("@/contexts/AdminContext", () => ({
  useAdmin: () => ({
    activeContextId: fixture.active,
    isAdminRestored: fixture.restored,
  }),
}));
vi.mock("@/contexts/CharacterContext", () => ({
  useCharacter: () => ({
    selectedCharacter: fixture.selected,
    setSelectedCharacter: fixture.select,
  }),
}));
vi.mock("@/hooks/use-character-persistence", () => ({
  useCharacterPersistence: () => ({
    loadCharacter: fixture.load,
    loadFoldersList: fixture.folders,
  }),
}));

const tree = (id: string) => (
  <CharacterRouteBoundary id={id} fallback={<h1>Identidade</h1>}>
    <p>
      {fixture.selected?.userId} · {fixture.selected?.id}
    </p>
    <button>Editar ficha</button>
  </CharacterRouteBoundary>
);

beforeEach(() => {
  vi.resetAllMocks();
  fixture.actor = { uid: "own" };
  fixture.admin = false;
  fixture.restored = true;
  fixture.active = "own";
  fixture.loading = false;
  fixture.selected = null;
  fixture.folders.mockResolvedValue([]);
  fixture.select.mockImplementation((character: typeof fixture.selected) => {
    fixture.selected = character;
  });
});
afterEach(cleanup);

describe("character route readiness is scoped to the viewer, owner and character", () => {
  it("keeps the fixed title while a direct route is pending and does not render the previous character during navigation", async () => {
    let complete!: (row: typeof fixture.selected) => void;
    fixture.load.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    fixture.selected = { id: "old", userId: "own" };
    const ui = render(tree("new"));
    expect(screen.getByRole("heading", { name: "Identidade" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Editar ficha" })).toBeNull();
    expect(screen.queryByText("own · old")).toBeNull();
    await act(async () => complete({ id: "new", userId: "own" }));
    ui.rerender(tree("new"));
    expect(screen.getByText("own · new")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Identidade" })).toBeNull();

    fixture.actor = { uid: "new-account" };
    fixture.active = "new-account";
    ui.rerender(tree("new"));
    expect(screen.getByRole("heading", { name: "Identidade" })).toBeTruthy();
    expect(screen.queryByText("own · new")).toBeNull();
  });

  it("does not render admin-context data until folder visibility resolves", async () => {
    fixture.admin = true;
    fixture.active = "another-owner";
    fixture.selected = { id: "x", userId: "another-owner", folderId: "f" };
    fixture.load.mockResolvedValue(fixture.selected);
    let settle!: (folders: unknown[]) => void;
    fixture.folders.mockImplementation(
      () =>
        new Promise((resolve) => {
          settle = resolve;
        }),
    );
    render(tree("x"));
    await waitFor(() => expect(fixture.folders).toHaveBeenCalledOnce());
    expect(screen.queryByRole("button")).toBeNull();
    await act(async () =>
      settle([{ id: "f", name: "Synthetic", adminHidden: true }]),
    );
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Ficha indisponível",
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("discards a delayed folder check after the viewer, owner and sheet scope switches", async () => {
    fixture.admin = true;
    fixture.active = "other";
    fixture.load.mockResolvedValueOnce({
      id: "same",
      userId: "other",
      folderId: "folder",
    });
    let settleOld!: (folders: unknown[]) => void;
    fixture.folders.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          settleOld = resolve;
        }),
    );
    const ui = render(tree("same"));
    await waitFor(() => expect(fixture.folders).toHaveBeenCalledOnce());
    expect(screen.queryByRole("button")).toBeNull();

    fixture.actor = { uid: "new-viewer" };
    fixture.active = "new-viewer";
    fixture.admin = false;
    fixture.selected = { id: "same", userId: "other", folderId: "folder" };
    fixture.load.mockResolvedValueOnce({ id: "same", userId: "new-viewer" });
    ui.rerender(tree("same"));
    expect(screen.queryByText("other · same")).toBeNull();
    await waitFor(() => expect(fixture.select).toHaveBeenCalledOnce());
    await act(async () => settleOld([]));
    expect(fixture.select).toHaveBeenCalledTimes(1);
    ui.rerender(tree("same"));
    expect(screen.getByText("new-viewer · same")).toBeTruthy();
  });

  it("keeps a resolved selection through same-scope renders, and errors are not loading shells", async () => {
    fixture.selected = { id: "ready", userId: "own" };
    const ui = render(tree("ready"));
    expect(screen.getByRole("button", { name: "Editar ficha" })).toBeTruthy();
    ui.rerender(tree("ready"));
    expect(fixture.load).not.toHaveBeenCalled();
    fixture.load.mockResolvedValue(null);
    ui.rerender(tree("missing"));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Ficha não encontrada",
    );
    expect(screen.queryByRole("heading")).toBeNull();
  });
});
