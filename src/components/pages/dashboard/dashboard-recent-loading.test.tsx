// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDashboardRecentCharacters } from "./use-dashboard-recent-characters";

const fixture = vi.hoisted(() => {
  if (typeof navigator.userAgent !== "string")
    Object.defineProperty(navigator, "userAgent", {
      value: "dashboard-test",
      configurable: true,
    });
  const noop = () => {};
  return { recent: vi.fn(), folders: vi.fn(), noop };
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: fixture.noop }),
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "synthetic-admin" } }),
}));
vi.mock("@/contexts/AdminContext", () => ({
  useAdmin: () => ({
    isAdminMode: true,
    targetUserId: "synthetic-owner",
    isAdminRestored: true,
    activeContextId: "synthetic-owner",
  }),
}));
vi.mock("@/contexts/CharacterContext", () => ({
  useCharacter: () => ({
    setSelectedCharacter: fixture.noop,
    setOpenNewDialog: fixture.noop,
  }),
}));
vi.mock("@/hooks/use-character-persistence", () => ({
  useCharacterPersistence: () => ({
    listenToRecentCharacters: fixture.recent,
    listenToFolders: fixture.folders,
    selectCharacter: fixture.noop,
    removeCharacter: fixture.noop,
  }),
}));
beforeEach(() => {
  vi.resetAllMocks();
  fixture.recent.mockReturnValue(fixture.noop);
  fixture.folders.mockReturnValue(fixture.noop);
});
afterEach(cleanup);

describe("dashboard recent cards await independent observer recovery", () => {
  it("does not publish a failed character snapshot when only folders recover", () => {
    const { result } = renderHook(useDashboardRecentCharacters);
    const [, characters, failCharacters] = fixture.recent.mock.calls[0];
    const [folders] = fixture.folders.mock.calls[0];
    const old = [{ id: "old", userId: "synthetic-owner", folderId: "f" }];
    act(() => characters(old));
    expect(result.current.isLoading).toBe(true);
    act(() => failCharacters(new Error("synthetic character listener")));
    expect(result.current.error).toBe("Erro ao sincronizar personagens");
    act(() => folders([{ id: "f", name: "Synthetic" }]));
    expect(result.current.characters).toEqual([]);
    expect(result.current.error).toBe("Erro ao sincronizar personagens");
    act(() =>
      characters([{ id: "new", userId: "synthetic-owner", folderId: "f" }]),
    );
    expect(result.current.characters.map(({ id }) => id)).toEqual(["new"]);
    expect(result.current.error).toBeNull();
  });
  it("keeps an admitted card while the character observer is unavailable, but honors newer folder visibility", () => {
    const { result } = renderHook(useDashboardRecentCharacters);
    const [, characters, failCharacters] = fixture.recent.mock.calls[0];
    const [folders] = fixture.folders.mock.calls[0];
    const rows = [{ id: "admitted", userId: "synthetic-owner", folderId: "f" }];
    act(() => folders([{ id: "f", name: "Synthetic" }]));
    act(() => characters(rows));
    expect(result.current.characters).toEqual(rows);
    act(() => failCharacters(new Error("synthetic transient error")));
    expect(result.current.characters).toEqual(rows);
    expect(result.current.error).toBe("Erro ao sincronizar personagens");
    act(() => folders([{ id: "f", name: "Synthetic", adminHidden: true }]));
    expect(result.current.characters).toEqual([]);
    expect(result.current.error).toBe("Erro ao sincronizar personagens");
  });
});
