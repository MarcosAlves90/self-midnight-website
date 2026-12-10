// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { EndTabletopCombat } from "./end-tabletop-combat";

vi.hoisted(() => {
  if (typeof navigator !== "undefined" && !navigator.userAgent)
    Object.defineProperty(navigator, "userAgent", { value: "Node.js/26", configurable: true });
});
afterEach(cleanup);

it("requires confirmation, submits the viewed version once, and gives focus back to the map", async () => {
  let resolve!: () => void;
  const end = vi.fn(() => new Promise<void>((done) => { resolve = done; }));
  const focus = vi.fn();
  render(<EndTabletopCombat started version={7} disabled={false} onEnd={end} onFocusScene={focus} />);
  fireEvent.click(screen.getByRole("button", { name: "Encerrar combate" }));
  const dialog = screen.getByRole("alertdialog");
  expect(end).not.toHaveBeenCalled();
  const confirm = within(dialog).getByRole("button", { name: "Encerrar combate" });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  expect(end).toHaveBeenCalledTimes(1);
  expect(end).toHaveBeenCalledWith(7);
  resolve();
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  await waitFor(() => expect(focus).toHaveBeenCalled());
});

it("doesn't send a command after a remote update invalidates the viewed turn", () => {
  const end = vi.fn(async () => {});
  const focus = vi.fn();
  const view = render(<EndTabletopCombat started version={7} disabled={false} onEnd={end} onFocusScene={focus} />);
  fireEvent.click(screen.getByRole("button", { name: "Encerrar combate" }));
  view.rerender(<EndTabletopCombat started version={8} disabled={false} onEnd={end} onFocusScene={focus} />);
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Encerrar combate" }));
  expect(end).not.toHaveBeenCalled();
  expect(screen.getByText(/A mesa mudou/)).toBeTruthy();
});
