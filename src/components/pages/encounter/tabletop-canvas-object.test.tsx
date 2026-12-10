// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { canvasObjectActions, CanvasObjectMoveDialog } from "./tabletop-canvas-object";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});
afterEach(cleanup);

it("renders the same ordered master operations for adapters without granting absent capabilities", () => {
  expect(canvasObjectActions([])).toEqual([]);
  const selected = canvasObjectActions([], { move: vi.fn(), remove: vi.fn() });
  expect(selected[0]).toMatchObject({ label: "Mestre", badge: "Só GM", submenu: [
    { label: "Mover" }, { label: "Remover da mesa", destructive: true },
  ] });
  expect(canvasObjectActions([], { move: vi.fn() })[0].submenu?.map(({ label }) => label)).toEqual(["Mover"]);
});

it("confirms the proposed offset once and refuses a stale target or cancelled move", async () => {
  const commit = vi.fn().mockResolvedValue(undefined);
  const close = vi.fn();
  const move = { position: { x: 5, y: 15 }, version: 3, step: 5, commit };
  const { rerender } = render(<CanvasObjectMoveDialog name="Bilhete" move={move} currentVersion={3} close={close} />);
  fireEvent.click(screen.getByRole("button", { name: "Direita" }));
  expect(commit).not.toHaveBeenCalled();
  const confirm = screen.getByRole<HTMLButtonElement>("button", { name: "Confirmar movimento" });
  rerender(<CanvasObjectMoveDialog name="Bilhete" move={move} currentVersion={4} close={close} />);
  expect(confirm.disabled).toBe(true);
  fireEvent.click(confirm);
  expect(commit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(close).toHaveBeenCalledTimes(1);
  rerender(<CanvasObjectMoveDialog name="Bilhete" move={move} currentVersion={3} close={close} />);
  fireEvent.click(confirm);
  await waitFor(() => expect(close).toHaveBeenCalledTimes(2));
  expect(commit).toHaveBeenCalledTimes(1);
  expect(commit).toHaveBeenCalledWith({ x: 10, y: 15 }, 3);
});
