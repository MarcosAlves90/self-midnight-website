// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { TabletopMobileCommandBar, tabletopMobilePanelId, type TabletopMobilePanel } from "./tabletop-mobile-command-bar";

vi.hoisted(() => {
  Object.defineProperty(globalThis, "navigator", {
    value: { ...globalThis.navigator, userAgent: "Node.js/26" },
    configurable: true,
  });
});
afterEach(cleanup);

function Workspace() {
  const [active, setActive] = useState<TabletopMobilePanel | null>(null);
  return <>
    <TabletopMobileCommandBar scope="fixture" active={active} onChange={setActive}
      toolLabel="Lápis" disabled={{ scene: true }} />
    {(["play", "pieces", "tools", "camera", "scene"] as const).map((key) =>
      <section key={key} id={tabletopMobilePanelId("fixture", key)} hidden={active !== key} />)}
  </>;
}

it("discloses one destination, and repeated activation closes it", () => {
  render(<Workspace />);
  const play = screen.getByRole("button", { name: "Jogo" });
  const pieces = screen.getByRole("button", { name: "Peças" });
  expect(screen.getAllByRole("button")).toHaveLength(5);
  fireEvent.click(play);
  expect(play.getAttribute("aria-expanded")).toBe("true");
  expect(document.getElementById(play.getAttribute("aria-controls")!)?.hidden).toBe(false);
  fireEvent.click(pieces);
  expect(play.getAttribute("aria-expanded")).toBe("false");
  expect(document.getElementById(play.getAttribute("aria-controls")!)?.hidden).toBe(true);
  expect(pieces.getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(pieces);
  expect(pieces.getAttribute("aria-expanded")).toBe("false");
});

it("retains the Tools destination name when using an active tool and honors availability", () => {
  render(<Workspace />);
  expect(screen.getByRole("button", { name: "Ferramentas · Lápis" }).textContent).toBe("Lápis");
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Cena" }).disabled).toBe(true);
});
