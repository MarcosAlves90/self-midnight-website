/**
 * @vitest-environment jsdom
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { CharacterConstructProfile } from "@/modules/constructs";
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
      bonus: undefined as number | undefined,
      type: "attribute",
    },
  ],
  selectedCharacterId: "hero-1",
  constructProfile: undefined as CharacterConstructProfile | undefined,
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
  useAttributesContext: () => ({
    attributes: mocks.attributes,
    constructProfile: mocks.constructProfile,
  }),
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
  mocks.constructProfile = undefined;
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

it("keeps a zero-rank skill available for a roll", () => {
  const previous = mocks.skills;
  mocks.skills = previous.map((skill) => ({ ...skill, value: 0, others: 0 }));
  try {
    render(<SkillsList />);
    expect(
      screen.getByRole("button", { name: "Rolar perícia Investigação" }),
    ).toBeTruthy();
  } finally {
    mocks.skills = previous;
  }
});

it("shows grades as text while locked and as inputs only in edit mode", () => {
  render(<SkillsList />);
  const table = within(screen.getByRole("table"));
  expect(
    table.queryByRole("textbox", { name: "Investigação valor" }),
  ).toBeNull();
  expect(table.getByRole("cell", { name: /^8$/ })).toBeTruthy();
  expect(table.getByRole("cell", { name: /^2$/ })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Editar perícias" }));
  expect(
    table.getByRole("textbox", { name: "Investigação valor" }),
  ).toBeTruthy();
});

it("keeps an active filter count and clear action visible with controls closed", () => {
  render(<SkillsList />);
  const toggle = screen.getByRole("button", {
    name: "Buscar e ordenar perícias",
  });
  fireEvent.click(toggle);
  fireEvent.change(screen.getByRole("textbox", { name: "Buscar perícias" }), {
    target: { value: "zzz" },
  });
  fireEvent.click(toggle);
  expect(screen.getByText(/0 de 1 perícias/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Limpar filtro" }));
  expect(screen.queryByText(/0 de 1 perícias/)).toBeNull();
  expect(
    screen.getByRole("button", { name: "Rolar perícia Investigação" }),
  ).toBeTruthy();
  expect(document.activeElement).toBe(toggle);
});

it("restores keyboard focus to the settings trigger on close", async () => {
  render(<SkillsList />);
  const trigger = screen.getByRole("button", {
    name: "Configurações de Perícias",
  });
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog", {
    name: "Configurações de Perícias",
  });
  fireEvent.keyDown(dialog, { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

describe("teamwork checks from the skills block", () => {
  function fill(label: string, value: string) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }

  function openTeamwork() {
    render(<SkillsList />);
    fireEvent.click(screen.getByRole("button", { name: "Teste de equipe" }));
    fill("Líder (ficha aberta)", "Íris");
    fill("Perícia compartilhada", "INVESTIGACAO");
    fill("CD do teste do líder", "22");
  }

  function addHelper(index: number, name: string, bonus?: string) {
    fireEvent.click(screen.getByRole("button", { name: "Adicionar ajudante" }));
    fill(`Nome do ajudante ${index}`, name);
    if (bonus !== undefined) {
      fireEvent.click(
        screen.getByLabelText(`Ajudante ${index} está apto para o mesmo teste`),
      );
      fill(`Bônus do ajudante ${index}`, bonus);
    }
  }

  function resolve() {
    fireEvent.click(
      screen.getByRole("button", { name: "Resolver teste de equipe" }),
    );
  }

  it("rolls only the leader when there are no helpers", () => {
    mocks.rollDice.mockReturnValue({ selected: 5 });
    openTeamwork();
    resolve();

    expect(screen.getByText("Falha · Íris: 19")).toBeTruthy();
    expect(screen.getByText("Modificador de auxílio: 0")).toBeTruthy();
    expect(mocks.rollDice).toHaveBeenCalledTimes(1);
  });

  it("sums helper degrees and identifies who was excluded", () => {
    mocks.rollDice
      .mockReturnValueOnce({ selected: 5 })
      .mockReturnValueOnce({ selected: 15 })
      .mockReturnValueOnce({ selected: 10 });
    openTeamwork();
    fill("Limite de ajudantes do mestre", "2");
    addHelper(1, "Atlas", "0");
    addHelper(2, "Vega", "0");
    addHelper(3, "Eco");
    resolve();

    expect(screen.getByText("Sucesso · Íris: 24")).toBeTruthy();
    expect(screen.getByText("Modificador de auxílio: +5")).toBeTruthy();
    expect(
      screen.getByText(/Atlas: d20 15, total 15 contra CD 10, graus \+2/),
    ).toBeTruthy();
    expect(
      screen.getByText(/Vega: d20 10, total 10 contra CD 10, graus \+1/),
    ).toBeTruthy();
    expect(
      screen.getByText(/Sem rolagem por falta de elegibilidade: Eco/),
    ).toBeTruthy();
    expect(mocks.rollDice).toHaveBeenCalledTimes(3);
  });

  it("applies failed assistance as a penalty and clears stale results", () => {
    mocks.rollDice
      .mockReturnValueOnce({ selected: 8 })
      .mockReturnValueOnce({ selected: 8 })
      .mockReturnValueOnce({ selected: 7 });
    openTeamwork();
    fill("Limite de ajudantes do mestre", "2");
    addHelper(1, "Atlas", "0");
    addHelper(2, "Vega", "0");
    resolve();

    expect(screen.getByText("Falha · Íris: 20")).toBeTruthy();
    expect(screen.getByText("Modificador de auxílio: -2")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remover ajudante 2" }));
    expect(screen.queryByText("Falha · Íris: 20")).toBeNull();
  });

  it("blocks excess helpers rather than arbitrarily dropping a participant", () => {
    openTeamwork();
    fill("Limite de ajudantes do mestre", "1");
    addHelper(1, "Atlas", "0");
    addHelper(2, "Vega", "0");
    resolve();

    expect(screen.getByRole("alert").textContent).toContain(
      "acima do limite 1",
    );
    expect(mocks.rollDice).not.toHaveBeenCalled();
  });

  it("rejects invalid, missing, and duplicate participant input before rolling", () => {
    openTeamwork();
    addHelper(1, "Íris", "1e2");
    resolve();
    expect(screen.getByRole("alert").textContent).toContain("limite inteiro");

    fill("Limite de ajudantes do mestre", "1");
    resolve();
    expect(screen.getByRole("alert").textContent).toContain("bônus inteiro");

    fill("Bônus do ajudante 1", "2");
    resolve();
    expect(screen.getByRole("alert").textContent).toContain(
      "não pode auxiliar a si próprio",
    );
    expect(mocks.rollDice).not.toHaveBeenCalled();
  });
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
    expect(
      screen.getByRole("radio", { name: "Rolar diretamente" }),
    ).toBeTruthy();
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

describe("comparative checks from the skills block", () => {
  function openComparison() {
    render(<SkillsList />);
    fireEvent.click(screen.getByRole("button", { name: "Teste comparativo" }));
    fireEvent.change(screen.getByLabelText("Primeiro participante"), {
      target: { value: "Íris" },
    });
    fireEvent.change(screen.getByLabelText("Segundo participante"), {
      target: { value: "Atlas" },
    });
  }

  function setValues(first: string, second: string) {
    fireEvent.change(screen.getByLabelText("Valor do primeiro participante"), {
      target: { value: first },
    });
    fireEvent.change(screen.getByLabelText("Valor do segundo participante"), {
      target: { value: second },
    });
  }

  function compare() {
    fireEvent.click(screen.getByRole("button", { name: "Comparar" }));
  }

  it.each([
    ["+8", "6", "Íris"],
    ["-4", "-2", "Atlas"],
  ])("compares %s and %s without rolling", (first, second, winner) => {
    openComparison();
    setValues(first, second);
    compare();

    expect(screen.getByText(`${winner} vence`)).toBeTruthy();
    expect(screen.getByText("Maior valor, sem rolagem.")).toBeTruthy();
    expect(mocks.rollDice).not.toHaveBeenCalled();
  });

  it.each([
    [10, "Íris"],
    [11, "Atlas"],
  ])("resolves equality with one d20 (%i)", (d20, winner) => {
    mocks.rollDice.mockReturnValue({ selected: d20 });
    openComparison();
    setValues("7", "7");
    compare();

    expect(screen.getByText(`${winner} vence`)).toBeTruthy();
    expect(screen.getByText(`Desempate: d20 = ${d20}.`)).toBeTruthy();
    expect(mocks.rollDice).toHaveBeenCalledTimes(1);
    expect(mocks.rollDice).toHaveBeenCalledWith({ count: 1, faces: 20 });
  });

  it.each(["", "1.5", "1e2", "9007199254740992"])(
    "rejects an incomplete or invalid value (%s) and discards stale results",
    (invalid) => {
      openComparison();
      setValues("8", "5");
      compare();
      expect(screen.getByText("Íris vence")).toBeTruthy();

      setValues("8", invalid);
      expect(screen.queryByText("Íris vence")).toBeNull();
      compare();
      expect(screen.getByRole("alert").textContent).toContain(
        "Informe um valor inteiro válido",
      );
      expect(mocks.rollDice).not.toHaveBeenCalled();
    },
  );

  it("rejects missing participants before rolling", () => {
    openComparison();
    fireEvent.change(screen.getByLabelText("Segundo participante"), {
      target: { value: "   " },
    });
    setValues("8", "8");
    compare();

    expect(screen.getByRole("alert").textContent).toContain(
      "Informe o nome dos dois participantes.",
    );
    expect(mocks.rollDice).not.toHaveBeenCalled();
  });
});

it("exposes the full long name without rolling or requiring edit rights", async () => {
  const previous = mocks.skills;
  const longName =
    "Investigação documental de arquivos históricos de uma especialização";
  mocks.skills = [{ ...previous[0], name: longName }];
  try {
    render(<SkillsList />);
    const trigger = screen.getByRole("button", { name: longName });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: longName });
    expect(
      within(dialog).getByRole("heading", { name: longName }),
    ).toBeTruthy();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(mocks.rollDice).not.toHaveBeenCalled();
    expect(mocks.updateSkill).not.toHaveBeenCalled();
  } finally {
    mocks.skills = previous;
  }
});

it("keeps whole-sheet totals with no matches and updates them when the sheet changes", () => {
  const previous = mocks.skills;
  mocks.skills = [
    { ...previous[0], value: 4, others: 2 },
    {
      ...previous[0],
      id: "PERCEPCAO",
      name: "Percepção",
      value: 2,
      others: -1,
    },
    { ...previous[0], id: "custom-1", name: "Arquivo", value: 1, others: 3 },
  ];
  try {
    const { rerender } = render(<SkillsList />);
    const total = () =>
      screen.getByRole("rowgroup", {
        name: "Totais de perícias da ficha inteira",
      });
    expect(
      within(total()).getByRole("cell", { name: "Total de Graus: 7" }),
    ).toBeTruthy();
    expect(
      within(total()).getByRole("cell", { name: "Total de Outros: 4" }),
    ).toBeTruthy();
    expect(total().textContent).toContain("Graus + Outros: 11");
    fireEvent.click(
      screen.getByRole("button", { name: "Buscar e ordenar perícias" }),
    );
    const search = screen.getByRole("textbox", { name: "Buscar perícias" });
    fireEvent.change(search, { target: { value: "arquivo" } });
    expect(total().textContent).toContain("Graus + Outros: 11");
    fireEvent.change(search, { target: { value: "sem correspondência" } });
    fireEvent.change(
      screen.getByRole("combobox", { name: "Ordenar perícias" }),
      { target: { value: "others-desc" } },
    );
    expect(screen.getByText("Nenhuma perícia encontrada")).toBeTruthy();
    expect(total().textContent).toContain("Graus + Outros: 11");
    mocks.skills = [{ ...previous[0], value: 1, others: -2 }];
    mocks.selectedCharacterId = "hero-2";
    rerender(<SkillsList />);
    expect(total().textContent).toContain("Graus + Outros: -1");
    mocks.skills = [];
    rerender(<SkillsList />);
    expect(total().textContent).toContain("Graus + Outros: 0");
  } finally {
    mocks.skills = previous;
  }
});

it("keeps row check totals in parity with direct rolls, including signed adjustments", () => {
  const originalSkills = mocks.skills;
  const originalAttributes = mocks.attributes;
  localStorage.setItem(preferenceKey(mocks.selectedCharacterId), "direct");
  mocks.skills = [
    { ...originalSkills[0], value: 3, others: -1 },
    { ...originalSkills[0], id: "custom-1", name: "Arquivo", value: 0, others: 0, onlyTrained: true },
    { ...originalSkills[0], id: "custom-2", name: "Sem vínculo", attribute: "", value: 0, others: 0 },
  ];
  mocks.attributes = [{ ...originalAttributes[0], value: 5, bonus: 2 }];
  try {
    const { rerender } = render(<SkillsList />);
    expect(screen.getByRole("columnheader", { name: "Total" })).toBeTruthy();
    expect(screen.getAllByText("7 INT")).toHaveLength(4);
    expect(screen.getByRole("cell", { name: "Total de Investigação: 9" }).textContent).toBe("9");
    expect(screen.getByRole("cell", { name: "Total de Arquivo indisponível: requer treinamento" }).textContent).toBe("—");
    expect(screen.getByRole("cell", { name: "Total de Sem vínculo indisponível" }).textContent).toBe("—");
    fireEvent.click(screen.getByRole("button", { name: "Rolar perícia Investigação" }));
    expect(mocks.rollDice).toHaveBeenCalledWith(expect.objectContaining({
      modifiers: [7, 3, -1],
    }));

    mocks.attributes = [{ ...originalAttributes[0], id: "AGI", name: "Agilidade", abbreviation: "AGI", value: -2, bonus: 0 }];
    mocks.skills = [{...mocks.skills[0], attribute: "AGI", value: 1, others: 1}];
    rerender(<SkillsList />);
    expect(screen.getAllByText("-2 AGI")).toHaveLength(2);
    expect(screen.getByRole("cell", { name: "Total de Investigação: 0" }).textContent).toBe("0");
    expect(screen.getByText("Graus + Outros:").textContent).toContain("2");
  } finally {
    mocks.skills = originalSkills;
    mocks.attributes = originalAttributes;
  }
});

const constructWithoutInt: CharacterConstructProfile = {
  kind: "construct",
  absentAbilities: "intellect-presence",
  noStamina: true,
  fortitudeImmunity: true,
};

it.each(["direct", "dialog"])(
  "blocks a stored but absent construct attribute in %s mode",
  (mode) => {
    localStorage.setItem(preferenceKey(mocks.selectedCharacterId), mode);
    mocks.constructProfile = constructWithoutInt;
    render(<SkillsList />);

    expect(screen.getByRole("cell", {
      name: "Total de Investigação indisponível: atributo ausente",
    }).textContent).toBe("—");
    fireEvent.click(screen.getByRole("button", { name: "Rolar perícia Investigação" }));
    const dialog = screen.getByRole("dialog", { name: "Teste de Investigação" });
    expect(within(dialog).getByText(/atributo necessário está ausente/)).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Rolar perícia" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Testar como rotina" })).toBeNull();
    expect(mocks.rollDice).not.toHaveBeenCalled();
  },
);

it("rechecks a construct attribute while the configured dialog remains open", () => {
  mocks.constructProfile = { ...constructWithoutInt, restoredAbilities: ["INT"] };
  const { rerender } = render(<SkillsList />);
  fireEvent.click(screen.getByRole("button", { name: "Rolar perícia Investigação" }));
  const dialog = screen.getByRole("dialog", { name: "Teste de Investigação" });
  expect(within(dialog).getByRole("button", { name: "Rolar perícia" })).toBeTruthy();

  mocks.constructProfile = constructWithoutInt;
  rerender(<SkillsList />);
  expect(within(dialog).getByText(/atributo necessário está ausente/)).toBeTruthy();
  expect(within(dialog).queryByRole("button", { name: "Rolar perícia" })).toBeNull();
  expect(within(dialog).queryByRole("button", { name: "Testar como rotina" })).toBeNull();
  expect(mocks.rollDice).not.toHaveBeenCalled();

  mocks.constructProfile = { ...constructWithoutInt, restoredAbilities: ["INT"] };
  rerender(<SkillsList />);
  mocks.rollDice.mockReturnValue({ selected: 10 });
  fireEvent.click(within(dialog).getByRole("button", { name: "Rolar perícia" }));
  expect(mocks.rollDice).toHaveBeenCalledOnce();
});
