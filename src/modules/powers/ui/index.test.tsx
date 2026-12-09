/**
 * @vitest-environment jsdom
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.hoisted(() => {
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
});

const mocks = vi.hoisted(() => ({
  powers: [] as import("./types").Power[],
  addPower: vi.fn(),
  updatePower: vi.fn(),
  deletePower: vi.fn(),
}));

vi.mock("@/contexts/StatusContext", () => ({
  useStatusContext: () => ({ powerLevel: 10 }),
}));
vi.mock("@/contexts/PowersContext", () => ({
  usePowersContext: () => ({
    powers: mocks.powers,
    addPower: mocks.addPower,
    updatePower: mocks.updatePower,
    deletePower: mocks.deletePower,
  }),
}));
vi.mock("@/modules/powers", () => ({ checkPowerLimit: () => false }));
vi.mock("./power-card", () => ({
  PowerCard: ({ viewMode }: { viewMode: string }) => (
    <span>{`Modo: ${viewMode}`}</span>
  ),
}));
vi.mock("./power-builder-modal", () => ({
  PowerBuilderModal: () => <div role="dialog" aria-label="Editor de poder" />,
}));

import PowersSection from "./index";

function installLocalStorageMock() {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => values.delete(key),
    clear: () => values.clear(),
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() {
      return values.size;
    },
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  mocks.powers = [];
});

describe("POWERS_BLOCK_ICON_ACTIONS", () => {
  it("icon-only add action opens the power builder", () => {
    installLocalStorageMock();
    render(<PowersSection />);
    fireEvent.click(screen.getByRole("button", { name: "Editar poderes" }));

    const addButton = screen.getByRole("button", { name: "Adicionar poder" });
    expect(addButton.textContent?.trim()).toBe("");
    expect(addButton.querySelector("svg")?.getAttribute("class")).toContain(
      "lucide-pencil",
    );

    fireEvent.click(addButton);
    expect(
      screen.getByRole("dialog", { name: "Editor de poder" }),
    ).toBeTruthy();
  });
});

it("labels the three views and remembers the selected mode", () => {
  installLocalStorageMock();
  mocks.powers = [
    {
      id: "power",
      name: "Poder",
      rank: 1,
      descriptors: [],
      effects: [],
      modifiers: [],
    },
  ];
  const section = render(<PowersSection />);
  const field = screen.getByRole("combobox", {
    name: "Visualização dos poderes",
  });
  expect(
    screen.getAllByRole("option").map((option) => option.textContent),
  ).toEqual(["Com capas", "Em grade", "Em lista"]);
  fireEvent.change(field, { target: { value: "blocos" } });
  expect(screen.getByText("Modo: blocos")).toBeTruthy();
  expect(localStorage.getItem("powers:viewMode")).toBe("blocos");
  section.unmount();
  render(<PowersSection />);
  expect(screen.getByText("Modo: blocos")).toBeTruthy();
});
