// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { NavMain } from "./nav-main";

const { path } = vi.hoisted(() => {
  const originalNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...originalNavigator,
      userAgent: "Node.js/26",
      get locks() {
        return originalNavigator.locks;
      },
    },
    configurable: true,
  });
  return { path: { value: "" } };
});

vi.mock("next/navigation", () => ({ usePathname: () => path.value }));
vi.mock("@/contexts/CharacterContext", () => ({
  useCharacter: () => ({ selectedCharacter: { id: "sheet-1" } }),
}));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));

afterEach(cleanup);

const root = "/dashboard/personagem";
const items = [
  {
    title: "Personagem",
    url: root,
    items: [
      { title: "Identidade", url: root + "/individual", characterScoped: true },
      { title: "Status", url: root + "/status", characterScoped: true },
      { title: "Inventário", url: root + "/inventario", characterScoped: true },
    ],
  },
  { title: "Encontros", url: root + "/encontro" },
];

function renderNavigation() {
  render(
    <SidebarProvider>
      <SidebarTrigger aria-label="Alternar barra lateral" />
      <NavMain items={items} />
    </SidebarProvider>,
  );
  return within(
    screen.getByRole("navigation", { name: "Navegação principal" }),
  );
}

describe("NavMain current section", () => {
  it.each([
    ["individual", "Identidade"],
    ["status", "Status"],
    ["inventario", "Inventário"],
  ])("retains a single visible current item on %s", (route, title) => {
    path.value = root + "/" + route + "/sheet-1";
    const nav = renderNavigation();
    const trigger = nav.getByRole("button", { name: "Personagem" });
    expect(trigger.getAttribute("data-active")).toBe("false");
    expect(
      nav.getByRole("link", { name: title }).getAttribute("aria-current"),
    ).toBe("page");

    fireEvent.click(trigger);
    expect(nav.queryByRole("link", { name: title })).toBeNull();
    expect(nav.getByRole("button", { name: "Personagem (seção atual)" })).toBe(
      trigger,
    );
    expect(trigger.getAttribute("data-active")).toBe("true");
    expect(trigger.hasAttribute("aria-current")).toBe(false);

    fireEvent.click(trigger);
    expect(trigger.getAttribute("data-active")).toBe("false");

    fireEvent.click(
      screen.getByRole("button", { name: "Alternar barra lateral" }),
    );
    expect(trigger.getAttribute("data-active")).toBe("true");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(trigger);
    expect(trigger.getAttribute("data-active")).toBe("false");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });

  it("does not activate Personagem on the standalone Encontros route", () => {
    path.value = root + "/encontro";
    const nav = renderNavigation();
    const trigger = nav.getByRole("button", { name: "Personagem" });
    fireEvent.click(trigger);
    expect(trigger.getAttribute("data-active")).toBe("false");
    expect(
      nav.getByRole("link", { name: "Encontros" }).getAttribute("aria-current"),
    ).toBe("page");
  });
});
