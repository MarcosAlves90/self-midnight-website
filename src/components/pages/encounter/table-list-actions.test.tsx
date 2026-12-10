// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TableListActions } from "./table-list-actions";

vi.hoisted(() => {
  if (typeof navigator !== "undefined" && !navigator.userAgent)
    Object.defineProperty(navigator, "userAgent", { value: "Node.js/26", configurable: true });
});
afterEach(cleanup);
const mesa = { id: "table-1", title: "Observatório", version: 7 };

describe("global table management", () => {
  it("offers a named confirmation, issues one removal, and never changes account ownership", async () => {
    let release!: () => void;
    const remove = vi.fn(() => new Promise<void>((resolve) => { release = resolve; }));
    const clone = vi.fn(async () => {});
    render(<TableListActions table={mesa} onClone={clone} onRemove={remove} />);
    fireEvent.keyDown(screen.getByRole("button", { name: "Opções da mesa Observatório" }), { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("menuitem", { name: "Excluir mesa" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    expect(dialog.getByText(/Observatório/)).toBeTruthy();
    expect(remove).not.toHaveBeenCalled();
    const confirm = dialog.getByRole("button", { name: "Excluir mesa" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith("table-1", 7);
    expect(clone).not.toHaveBeenCalled();
    release();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("asks for confirmation before an owner hides a table and preserves invitations", async () => {
    const onRemove = vi.fn(async () => {});
    const onClone = vi.fn(async () => {});
    const onSetVisibility = vi.fn(async () => {});
    render(<TableListActions table={mesa} onClone={onClone} onRemove={onRemove} onSetVisibility={onSetVisibility} />);
    fireEvent.keyDown(screen.getByRole("button", { name: /Opções da mesa/ }), { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("menuitem", { name: "Privacidade da mesa" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    expect(dialog.getByText(/Jogadores convidados mantêm o acesso/)).toBeTruthy();
    expect(onSetVisibility).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "Ocultar dos outros admins" }));
    await waitFor(() => expect(onSetVisibility).toHaveBeenCalledWith(mesa.id, true, mesa.version));
    expect(onRemove).not.toHaveBeenCalled();
    expect(onClone).not.toHaveBeenCalled();
  });

  it("requires reopening the confirmation if another participant changes the table", async () => {
    const remove = vi.fn(async () => {});
    const clone = vi.fn(async () => {});
    const view = render(<TableListActions table={mesa} onClone={clone} onRemove={remove} />);
    fireEvent.keyDown(screen.getByRole("button", { name: "Opções da mesa Observatório" }), { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("menuitem", { name: "Excluir mesa" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    view.rerender(<TableListActions table={{ ...mesa, version: 8 }} onClone={clone} onRemove={remove} />);
    fireEvent.click(dialog.getByRole("button", { name: "Excluir mesa" }));
    expect(dialog.getByRole("status").textContent).toMatch(/A mesa mudou/);
    expect(remove).not.toHaveBeenCalled();
  });
});
