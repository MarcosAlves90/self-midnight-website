// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGallery } from "./use-gallery";

const fixture = vi.hoisted(() => {
  if (typeof navigator.userAgent !== "string") {
    Object.defineProperty(navigator, "userAgent", {
      value: "gallery-test",
      configurable: true,
    });
  }
  const noop = () => {};
  return { listenCharacters: vi.fn(), listenFolders: vi.fn(), noop };
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: fixture.noop }),
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "synthetic-admin" }, isAdmin: true }),
}));
vi.mock("@/contexts/CharacterContext", () => ({
  useCharacter: () => ({
    setSelectedCharacter: fixture.noop,
    setOpenNewDialog: fixture.noop,
  }),
}));
vi.mock("@/contexts/AdminContext", () => ({
  useAdmin: () => ({
    isAdminMode: true,
    targetUserId: "synthetic-owner",
    isAdminRestored: true,
    activeContextId: "synthetic-owner",
    users: [],
  }),
}));
vi.mock("@/hooks/use-character-persistence", () => ({
  useCharacterPersistence: () => ({
    listenToCharacters: fixture.listenCharacters,
    listenToFolders: fixture.listenFolders,
  }),
}));

beforeEach(() => {
  vi.resetAllMocks();
  fixture.listenCharacters.mockReturnValue(fixture.noop);
  fixture.listenFolders.mockReturnValue(fixture.noop);
});
afterEach(cleanup);

describe("cross-owner gallery pending state", () => {
  it("does not publish character rows before the folder admission data, including a failed then recovered folder observer", () => {
    const { result } = renderHook(useGallery);
    const [characters] = fixture.listenCharacters.mock.calls[0];
    const [folders, failFolders] = fixture.listenFolders.mock.calls[0];
    const synthetic = [
      {
        id: "fictional",
        userId: "synthetic-owner",
        folderId: "fictional-folder",
      },
    ];
    act(() => characters(synthetic));
    expect(result.current.isLoading).toBe(true);
    expect(result.current.characters).toEqual([]);
    act(() => failFolders(new Error("synthetic folder failure")));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeTruthy();
    expect(result.current.characters).toEqual([]);
    act(() => characters(synthetic));
    expect(result.current.characters).toEqual([]);
    act(() => folders([{ id: "fictional-folder", name: "Synthetic" }]));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.characters).toEqual(synthetic);
  });
});
