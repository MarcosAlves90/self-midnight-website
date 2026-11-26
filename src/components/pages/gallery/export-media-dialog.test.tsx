/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ExportMediaDialog } from "./export-media-dialog";

vi.hoisted(() => {
  const original = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...original,
      userAgent: "Node.js/26",
      get locks() {
        return original.locks;
      },
    },
    configurable: true,
  });
});
afterEach(cleanup);

it("states the policy and confirms only when the user chooses export", () => {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <ExportMediaDialog
      omitted={["Heroína › Poder › Alternativo"]}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />,
  );
  expect(screen.getByText("Heroína › Poder › Alternativo")).toBeTruthy();
  expect(
    screen.getByText(/não leva imagens de poderes nem links/),
  ).toBeTruthy();
  expect(onConfirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(onCancel).toHaveBeenCalledOnce();
  expect(onConfirm).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "Exportar sem imagens de poderes" }),
  );
  expect(onConfirm).toHaveBeenCalledOnce();
});
