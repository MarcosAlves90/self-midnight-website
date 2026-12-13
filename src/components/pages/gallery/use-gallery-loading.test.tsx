// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGallery } from "./use-gallery";
import CharacterGallery from "./character-gallery";

const fixture = vi.hoisted(() => {
  if (typeof navigator.userAgent !== "string") {
    Object.defineProperty(navigator, "userAgent", {
      value: "gallery-test",
      configurable: true,
    });
  }
  const noop = () => {};
  const listeners = new Set<() => void>();
  const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  };
  return {
    listeners,
    subscribe,
    listenCharacters: vi.fn(),
    listenFolders: vi.fn(),
    noop,
    target: "synthetic-owner" as string | null,
    resetAdmin: vi.fn(),
  };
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
vi.mock("@/contexts/AdminContext", async () => {
  const { useSyncExternalStore } = await import("react");
  return {
    useAdmin: () => {
      const target = useSyncExternalStore(
        fixture.subscribe,
        () => fixture.target,
      );
      return {
        isAdminMode: true,
        targetUserId: target,
        targetUserLabel: target ? "Synthetic owner" : null,
        isAdminRestored: true,
        activeContextId: target,
        users: [
          {
            id: "synthetic-owner",
            displayName: "Synthetic owner",
            email: "synthetic@example.invalid",
          },
        ],
        resetAdmin: fixture.resetAdmin,
      };
    },
  };
});
vi.mock("@/hooks/use-character-persistence", () => ({
  useCharacterPersistence: () => ({
    listenToCharacters: fixture.listenCharacters,
    listenToFolders: fixture.listenFolders,
  }),
}));

beforeEach(() => {
  vi.resetAllMocks();
  fixture.target = "synthetic-owner";
  fixture.resetAdmin.mockImplementation(() => {
    fixture.target = null;
    fixture.listeners.forEach((fn) => fn());
  });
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
  it("keeps account exit available while foreign folders are loading or failed", () => {
    render(<CharacterGallery />);
    const exit = screen.getByRole("button", {
      name: "Contas",
    }) as HTMLButtonElement;
    expect(exit.disabled).toBe(false);
    const [characters] = fixture.listenCharacters.mock.calls[0];
    const [, fail] = fixture.listenFolders.mock.calls[0];
    act(() =>
      characters([
        {
          id: "foreign",
          userId: "synthetic-owner",
          folderId: "folder",
          identity: { name: "Previous selection marker" },
        },
      ]),
    );
    act(() => fail(new Error("synthetic folder failure")));
    expect(exit.disabled).toBe(false);
    fireEvent.click(exit);
    expect(fixture.resetAdmin).toHaveBeenCalledOnce();
    expect(screen.queryByText("Previous selection marker")).toBeNull();
    expect(screen.getByText("Synthetic owner")).toBeTruthy();
  });
});
