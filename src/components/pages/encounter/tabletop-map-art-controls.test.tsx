// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { defaultMapArtBrush } from "@/lib/tabletop-map-art";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { TabletopMapArtControls, type MapArtTool } from "./tabletop-map-art-controls";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});
vi.mock("@/lib/tabletop-map-art-client", () => ({ requestMapArt: vi.fn() }));
afterEach(cleanup);

function Tools() {
  const [tool, setTool] = useState<MapArtTool>(null);
  const [brush, setBrush] = useState(defaultMapArtBrush);
  return <TabletopMapArtControls tableId="test-table" tool={tool} setTool={setTool} brush={brush} setBrush={setBrush} />;
}

it("shows the default cursor and always marks exactly one tool as selected", () => {
  render(<Tools />);
  const pressed = () => screen.getAllByRole("button", { pressed: true }).map((button) => button.getAttribute("aria-label"));
  expect(pressed()).toEqual(["Cursor"]);
  fireEvent.click(screen.getByRole("button", { name: "Lápis" }));
  expect(pressed()).toEqual(["Lápis"]);
  fireEvent.click(screen.getByRole("button", { name: "Ponteiro" }));
  expect(pressed()).toEqual(["Ponteiro"]);
  fireEvent.click(screen.getByRole("button", { name: "Ponteiro" }));
  expect(pressed()).toEqual(["Cursor"]);
  fireEvent.click(screen.getByRole("button", { name: "Lápis" }));
  fireEvent.click(screen.getByRole("button", { name: "Cursor" }));
  expect(pressed()).toEqual(["Cursor"]);
});

it("shows seven named radio swatches and keeps thickness independent", () => {
  render(<Tools />);
  expect(screen.queryByRole("group", { name: "Cor do pincel" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Lápis" }));
  const palette = screen.getByRole("group", { name: "Cor do pincel" });
  const colors = screen.getAllByRole<HTMLInputElement>("radio");
  const defaultColor = screen.getByRole<HTMLInputElement>("radio", { name: "Padrão" });
  const red = screen.getByRole<HTMLInputElement>("radio", { name: "Vermelho" });
  const width = screen.getByLabelText<HTMLSelectElement>("Grossura do pincel");
  expect(colors).toHaveLength(7);
  expect(palette.textContent).not.toContain("Vermelho");
  expect(defaultColor.checked).toBe(true);
  expect(width.value).toBe("4");
  fireEvent.click(red);
  expect(red.checked).toBe(true);
  expect(colors.filter(({ checked }) => checked)).toEqual([red]);
  expect(width.value).toBe("4");
  fireEvent.change(width, { target: { value: "12" } });
  expect(red.checked).toBe(true);
  fireEvent.click(defaultColor);
  expect(defaultColor.checked).toBe(true);
  expect(width.value).toBe("12");
  fireEvent.click(screen.getByRole("button", { name: "Ponteiro" }));
  expect(screen.queryAllByRole("radio")).toHaveLength(0);
  expect(screen.queryByLabelText("Grossura do pincel")).toBeNull();
});
