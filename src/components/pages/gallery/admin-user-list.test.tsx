/** @vitest-environment jsdom */

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UserProfile } from "@/services/user-service";

// The shared Web Locks shim copies navigator's enumerable properties only.
vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...originalNavigator,
      userAgent: "Node.js",
      get locks() {
        return originalNavigator.locks;
      },
    },
    configurable: true,
  });
});

const mocks = vi.hoisted(() => ({
  updateUserSettings: vi.fn(),
  deleteUser: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@/contexts/AdminContext", () => ({
  useAdmin: () => ({
    updateUserSettings: mocks.updateUserSettings,
    deleteUser: mocks.deleteUser,
  }),
}));

vi.mock("@/lib/toast", () => ({
  toast: { success: mocks.success, error: mocks.error },
}));

import { AdminUserList } from "./admin-user-list";

const account: UserProfile = {
  id: "fictional-account-123",
  displayName: "Marina Dias",
  email: "marina.dias@example.test",
  photoURL: null,
  updatedAt: new Date(0),
  isAdmin: true,
  disabled: true,
};

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function openActions() {
  fireEvent.keyDown(
    screen.getByRole("button", { name: "Ações de Marina Dias" }),
    { key: "Enter" },
  );
}

describe("AdminUserList", () => {
  it("shows both account statuses and opens the chosen gallery from the dedicated control", () => {
    const onUserClick = vi.fn();
    render(<AdminUserList users={[account]} onUserClick={onUserClick} />);

    expect(screen.getByText("Admin")).toBeTruthy();
    expect(screen.getByText("Suspensa")).toBeTruthy();
    expect(screen.getByText("marina.dias@example.test")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Abrir fichas de Marina Dias" }),
    );
    expect(onUserClick).toHaveBeenCalledWith(account.id);
  });

  it.each([
    ["Remover admin", { isAdmin: false }],
    ["Descongelar conta", { disabled: false }],
  ])(
    "routes %s to the right account without opening its gallery",
    async (command, update) => {
      const onUserClick = vi.fn();
      render(<AdminUserList users={[account]} onUserClick={onUserClick} />);
      openActions();
      fireEvent.click(screen.getByRole("menuitem", { name: command }));
      await waitFor(() => expect(mocks.success).toHaveBeenCalled());
      expect(mocks.updateUserSettings).toHaveBeenCalledWith(account.id, update);
      expect(onUserClick).not.toHaveBeenCalled();
    },
  );

  it("never deletes a user on menu selection or cancellation", async () => {
    render(<AdminUserList users={[account]} onUserClick={vi.fn()} />);
    openActions();
    fireEvent.click(screen.getByRole("menuitem", { name: "Excluir conta" }));
    expect(
      screen.getByRole("alertdialog", { name: "Excluir conta?" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(mocks.deleteUser).not.toHaveBeenCalled();
  });

  it("retains the confirmation after failure and deletes only with explicit confirmation", async () => {
    mocks.deleteUser.mockRejectedValueOnce(new Error("network issue"));
    render(<AdminUserList users={[account]} onUserClick={vi.fn()} />);
    openActions();
    fireEvent.click(screen.getByRole("menuitem", { name: "Excluir conta" }));
    fireEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
    await waitFor(() =>
      expect(mocks.error).toHaveBeenCalledWith("Erro ao excluir usuário"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(mocks.deleteUser.mock.calls).toEqual([[account.id], [account.id]]);
  });
});
