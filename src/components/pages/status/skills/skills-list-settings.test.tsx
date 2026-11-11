/**
 * @vitest-environment jsdom
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  skills: [
    {
      id: "INVESTIGACAO",
      name: "Investigação",
      attribute: "INT",
      value: 8,
      others: 2,
      onlyTrained: false,
    },
  ],
  attributes: [
    {
      id: "INT",
      name: "Intelecto",
      abbreviation: "INT",
      color: "blue",
      value: 4,
      type: "attribute",
    },
  ],
  selectedCharacterId: "hero-1",
  markFieldDirty: vi.fn(),
  updateSkill: vi.fn(),
  addSpecialization: vi.fn(),
  removeSkill: vi.fn(),
  rollDice: vi.fn(),
}));

vi.mock("@/contexts/SkillsContext", () => ({
  useSkillsContext: () => ({
    skills: mocks.skills,
    updateSkill: mocks.updateSkill,
    addSpecialization: mocks.addSpecialization,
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
  useAttributesContext: () => ({ attributes: mocks.attributes }),
}));
vi.mock("@/contexts/StatusContext", () => ({
  useStatusContext: () => ({ powerLevel: 10 }),
}));
vi.mock("@/lib/dice-system", () => ({ rollDice: mocks.rollDice }));

import SkillsList from "./index";

const preferenceKey = (characterId: string) =>
  `midnight:status-block:skills-roll-mode:${characterId}`;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
beforeEach(() => {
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
  mocks.selectedCharacterId = "hero-1";
});

describe("SKILL_ROLL_MODE_SETTINGS", () => {
  it("persists the direct skill-roll choice for the selected character", () => {
    render(<SkillsList />);
    fireEvent.click(
      screen.getByRole("button", { name: "Configurações de Perícias" }),
    );
    fireEvent.click(screen.getByRole("radio", { name: "Rolar diretamente" }));

    expect(localStorage.getItem(preferenceKey("hero-1"))).toBe("direct");
  });

  it("direct mode rolls without opening the skill setup dialog", () => {
    localStorage.setItem(preferenceKey("hero-1"), "direct");
    render(<SkillsList />);
    fireEvent.click(
      screen.getByRole("button", { name: "Rolar perícia Investigação" }),
    );

    expect(mocks.rollDice).toHaveBeenCalledWith({
      count: 1,
      faces: 20,
      modifiers: [4, 8, 2],
      notify: true,
      color: "blue",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the configured setup dialog as the default mode", () => {
    render(<SkillsList />);
    fireEvent.click(
      screen.getByRole("button", { name: "Rolar perícia Investigação" }),
    );

    expect(screen.getByText("Teste de Investigação")).toBeTruthy();
    expect(mocks.rollDice).not.toHaveBeenCalled();
  });

  it("does not reuse one character's direct preference for another", () => {
    localStorage.setItem(preferenceKey("hero-1"), "direct");
    mocks.selectedCharacterId = "hero-2";
    render(<SkillsList />);
    fireEvent.click(
      screen.getByRole("button", { name: "Rolar perícia Investigação" }),
    );

    expect(screen.getByText("Teste de Investigação")).toBeTruthy();
    expect(mocks.rollDice).not.toHaveBeenCalled();
  });
});
