// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
  return <TabletopMapArtControls tableId="test-table" tool={tool} setTool={setTool} />;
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
