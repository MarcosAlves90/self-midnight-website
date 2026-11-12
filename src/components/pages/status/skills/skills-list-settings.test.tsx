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
  it("settings precede the pencil add action in edit mode", () => {
    render(<SkillsList />);
    fireEvent.click(screen.getByTitle("Ativar modo de edição"));

    const settings = screen.getByRole("button", {
      name: "Configurações de Perícias",
    });
    const addSpecialization = screen.getByRole("button", {
      name: "Adicionar Especialização",
    });
    expect(
      Boolean(
        settings.compareDocumentPosition(addSpecialization) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    const editToggle = screen.getByTitle("Desativar modo de edição");
    expect(
      Boolean(
        addSpecialization.compareDocumentPosition(editToggle) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
  });

  it("settings remain available while locked", () => {
    render(<SkillsList />);
    fireEvent.click(
      screen.getByRole("button", { name: "Configurações de Perícias" }),
    );

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Rolar diretamente" })).toBeTruthy();
  });

  it("roll modes explain behavior and expose styled radio choices", () => {
    render(<SkillsList />);
    fireEvent.click(
      screen.getByRole("button", { name: "Configurações de Perícias" }),
    );

    const direct = screen.getByRole("radio", { name: "Rolar diretamente" });
    const configured = screen.getByRole("radio", {
      name: "Abrir modal de configuração",
    });
    expect(direct.tagName).toBe("INPUT");
    expect(configured.tagName).toBe("INPUT");
    expect((direct as HTMLInputElement).checked).toBe(false);
    expect((configured as HTMLInputElement).checked).toBe(true);
    expect(direct.getAttribute("aria-describedby")).toBeTruthy();
    expect(configured.getAttribute("aria-describedby")).toBeTruthy();
    expect(screen.getByRole("dialog").textContent).toMatch(
      /imediatamente.*1d20.*modificadores.*sem.*dificuldade/i,
    );
    expect(screen.getByRole("dialog").textContent).toMatch(
      /dificuldade.*oposição.*condições/i,
    );
    expect(direct.closest("label")?.className).not.toContain("bg-primary/10");
    expect(configured.closest("label")?.className).toContain("bg-primary/10");

    fireEvent.click(direct);
    expect((direct as HTMLInputElement).checked).toBe(true);
    expect(direct.closest("label")?.className).toContain("bg-primary/10");
  });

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

  it("does not render Selecionado badge when a roll mode is selected", () => {
    render(<SkillsList />);
    fireEvent.click(
      screen.getByRole("button", { name: "Configurações de Perícias" }),
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).not.toContain("Selecionado");

    fireEvent.click(screen.getByRole("radio", { name: "Rolar diretamente" }));
    expect(dialog.textContent).not.toContain("Selecionado");
  });
});
