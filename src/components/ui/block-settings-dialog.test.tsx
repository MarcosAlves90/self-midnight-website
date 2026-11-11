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

describe("STATUS_BLOCK_SETTINGS", () => {
  it("settings are available while the skill block is locked", () => {
    installLocalStorageMock();
    render(<SkillsList isEditMode={false} />);
    const settingsButton = screen.getByRole("button", {
      name: "Configurações de Perícias",
    });
    expect(settingsButton).toBeTruthy();

    fireEvent.click(settingsButton);
    expect(screen.getByRole("dialog").textContent).toContain("Modo de teste");
    expect(
      screen.getByRole("radio", { name: "Rolar diretamente" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("radio", { name: "Abrir modal de configuração" }),
    ).toBeTruthy();
  });
});
