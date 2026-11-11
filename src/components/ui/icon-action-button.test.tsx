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
  skills: [] as unknown[],
  addSpecialization: vi.fn(),
  updateSkill: vi.fn(),
  removeSkill: vi.fn(),
  markFieldDirty: vi.fn(),
  selectedCharacterId: "hero-1",
}));

vi.mock("@/contexts/SkillsContext", () => ({
  useSkillsContext: () => ({
    skills: mocks.skills,
    addSpecialization: mocks.addSpecialization,
    updateSkill: mocks.updateSkill,
    removeSkill: mocks.removeSkill,
    markFieldDirty: mocks.markFieldDirty,
    lastPrecisionViolation: null,
  }),
}));
vi.mock("@/contexts/CharacterSheetContext", () => ({
  useCharacterSheet: () => ({ state: { advantages: [] } }),
}));
vi.mock("@/contexts/CharacterContext", () => ({
  useCharacter: () => ({
    selectedCharacter: { id: mocks.selectedCharacterId },
  }),
}));
vi.mock("@/contexts/AttributesContext", () => ({
  useAttributesContext: () => ({ attributes: [] }),
}));
vi.mock("@/contexts/StatusContext", () => ({
  useStatusContext: () => ({ powerLevel: 10 }),
}));

import SkillsList from "../pages/status/skills/index";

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
});

describe("STATUS_BLOCK_ICON_ACTIONS", () => {
  it("icon-only add action opens the specialization dialog", () => {
    installLocalStorageMock();
    render(<SkillsList />);
    fireEvent.click(screen.getByTitle("Ativar modo de edição"));

    const addButton = screen.getByRole("button", {
      name: "Adicionar Especialização",
    });
    expect(addButton.textContent?.trim()).toBe("");
    expect(addButton.querySelector("svg")?.getAttribute("class")).toContain(
      "lucide-pencil",
    );

    fireEvent.click(addButton);
    expect(screen.getByText("Nova Especialização")).toBeTruthy();
  });
});
