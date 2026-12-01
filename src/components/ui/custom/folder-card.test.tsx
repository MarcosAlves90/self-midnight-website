// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FolderCard } from "./folder-card";

vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      userAgent: "Node.js",
      get locks() { return navigator.locks; },
    },
    configurable: true,
  });
});

afterEach(cleanup);

describe("FolderCard", () => {
  const folder = { id: "folder", name: "Night archive" };

  it("has separate focusable controls for opening the folder and its actions", () => {
    const onClick = vi.fn();
    const onEdit = vi.fn();
    render(
      <FolderCard folder={folder} onClick={onClick} onEdit={onEdit} onDelete={vi.fn()} />,
    );

    const open = screen.getByRole("button", { name: "Abrir pasta Night archive" });
    const actions = screen.getByRole("button", { name: "Abrir ações da pasta Night archive" });
    expect(open.contains(actions)).toBe(false);
    fireEvent.keyDown(actions, { key: "Enter" });
    fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: "Editar nome" }));
    expect(onEdit).toHaveBeenCalledOnce();
    expect(onClick).not.toHaveBeenCalled();
    fireEvent.click(open);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it.each([
    { adminHidden: true, adminHiddenByAncestor: true, reason: "Oculta p/ admins" },
    { adminHidden: false, adminHiddenByAncestor: true, reason: "Oculta pela pasta pai" },
  ])("names the reason for a hidden folder: $reason", ({ reason, ...visibility }) => {
    render(<FolderCard folder={folder} onClick={vi.fn()} onDelete={vi.fn()} {...visibility} />);
    const describedBy = screen.getByRole("button", { name: "Abrir pasta Night archive" }).getAttribute("aria-describedby");
    expect(document.getElementById(describedBy ?? "")?.textContent).toBe(reason);
  });

  it("preserves a custom action label in Notes", () => {
    render(<FolderCard folder={folder} onClick={vi.fn()} onDelete={vi.fn()} label="Acessar Notas" />);
    expect(screen.getByText("Acessar Notas")).toBeTruthy();
  });
});
