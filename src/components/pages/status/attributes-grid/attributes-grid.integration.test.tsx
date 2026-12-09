/**
 * @vitest-environment jsdom
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

// vi.hoisted runs before @testing-library/react import, so navigator.userAgent
// is set as a plain string before vitest.setup.ts redefines navigator and the
// spread loses the non-enumerable getter. Locks are preserved via the setup.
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

import { render, fireEvent, act, cleanup } from "@testing-library/react";
import AttributesGrid from "./attributes-grid";
import { rollDice } from "@/lib/dice-system";

vi.mock("@/lib/dice-system", () => ({ rollDice: vi.fn() }));

// Mutable ref used by both the mock factory and assertions so tests observe
// live updates instead of a stale snapshot captured at module evaluation time.
const attrsRef = vi.hoisted(() => ({
  current: [] as {
    id: string;
    name: string;
    abbreviation: string;
    color: string;
    value: number;
    bonus?: number;
    type: "attribute";
    description?: string;
  }[],
}));

let updateAttrFn = vi.fn();
let markDirtyFn = vi.fn();
let constructProfile: import("@/modules/constructs").CharacterConstructProfile | undefined;
const buyAbility = vi.fn();

vi.mock("@/contexts/AttributesContext", () => ({
  useAttributesContext: () => ({
    get attributes() {
      return attrsRef.current;
    },
    updateAttributes: (fn: Parameters<typeof updateAttrFn>[0]) => {
      updateAttrFn(fn);
      if (typeof fn === "function") {
        attrsRef.current = fn(attrsRef.current);
      }
    },
    markFieldDirty: markDirtyFn,
    constructProfile,
    buyConstructAbility: buyAbility,
  }),
}));

vi.mock("next/dynamic", () => ({
  default: (m: unknown) => m,
  __esModule: true,
}));

describe("ATTRIBUTE_NEGATIVE_UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    constructProfile = undefined;
    attrsRef.current = [
      {
        id: "FOR",
        name: "Força",
        abbreviation: "FOR",
        color: "red",
        value: 0,
        type: "attribute",
      },
      {
        id: "VIG",
        name: "Vigor",
        abbreviation: "VIG",
        color: "green",
        value: 0,
        type: "attribute",
      },
      {
        id: "AGI",
        name: "Agilidade",
        abbreviation: "AGI",
        color: "amber",
        value: 0,
        type: "attribute",
      },
    ];
    updateAttrFn = vi.fn();
    markDirtyFn = vi.fn();
  });

  afterEach(() => {
    cleanup();
  });

  function getInputByAbbrev(abb: string) {
    // base value input id is `${abb}-base`
    return document.querySelector(`input#${abb}-base`) as HTMLInputElement;
  }

  it("labels absent Construct traits and only offers allowed buybacks in edit mode", () => {
    constructProfile = { kind: "construct", absentAbilities: "strength-agility", noStamina: true, fortitudeImmunity: true, restoredAbilities: ["AGI"] };
    const view = render(<AttributesGrid />);
    expect(view.queryByRole("button", { name: "Comprar Força por 2 PP" })).toBeNull();
    fireEvent.click(view.getByRole("button", { name: "Editar atributos" }));
    expect(view.queryByRole("button", { name: /Comprar Vigor|Comprar Agilidade/ })).toBeNull();
    expect(view.queryByRole("button", { name: /Rolar dado para Vigor/ })).toBeNull();
    fireEvent.click(view.getByRole("button", { name: "Comprar Força por 2 PP" }));
    expect(buyAbility).toHaveBeenCalledTimes(1);
    expect(buyAbility).toHaveBeenCalledWith("FOR");
  });

  it("shows a roll action for every attribute even when the value is zero", () => {
    const { container, getByRole } = render(<AttributesGrid />);
    for (const attribute of attrsRef.current) {
      expect(
        getByRole("button", { name: "Rolar dado para " + attribute.name }),
      ).toBeTruthy();
      const card = container.querySelector(
        `[data-attribute-card="${attribute.abbreviation}"]`,
      );
      expect(card?.querySelector("[data-attribute-total]")?.textContent).toBe(
        "0",
      );
    }
  });

  it("restores the canonical accent for legacy attributes with no stored color", () => {
    attrsRef.current[0] = { ...attrsRef.current[0], color: "" };
    const { container, getByRole } = render(<AttributesGrid />);
    const forca = container.querySelector<HTMLElement>('[data-attribute-card="FOR"]');
    const vigor = container.querySelector<HTMLElement>('[data-attribute-card="VIG"]');

    expect(forca?.style.getPropertyValue("--attribute-accent")).toBe("#ef6476");
    expect(vigor?.style.getPropertyValue("--attribute-accent")).toBe("#45bb83");
    expect(getByRole("button", { name: "Rolar dado para Força" })).toBeTruthy();
  });

  it("shows the actual roll modifier separately when a bonus changes the visible total", () => {
    attrsRef.current[0] = { ...attrsRef.current[0], value: 3, bonus: 2 };
    const { container, getByRole } = render(<AttributesGrid />);
    const card = container.querySelector('[data-attribute-card="FOR"]');
    expect(card?.querySelector("[data-attribute-total]")?.textContent).toBe(
      "5",
    );
    const roll = getByRole("button", { name: "Rolar dado para Força" });
    const details = document.getElementById(
      roll.getAttribute("aria-describedby") ?? "",
    );
    expect(details?.textContent).toContain("Base da rolagem +3");
    expect(details?.textContent).toContain("Bônus +2");
    fireEvent.click(roll);
    expect(rollDice).toHaveBeenCalledWith(
      expect.objectContaining({ modifiers: [3] }),
    );
  });

  it("ENABLE_EDIT_MODE: botão com título 'Ativar modo de edição' habilita inputs", () => {
    const { container } = render(<AttributesGrid />);

    // edit toggle button should be present with inactive title
    const toggleBtn = container.querySelector(
      'button[title="Ativar modo de edição"]',
    );
    expect(toggleBtn).toBeTruthy();

    act(() => {
      fireEvent.click(toggleBtn!);
    });

    // after clicking, inputs should no longer be disabled
    const forInput = getInputByAbbrev("FOR");
    expect(forInput.disabled).toBe(false);
  });

  it("NEGATIVE_TWO_PERSISTS: digitar '-2' em FOR e.blur confirma valor -2 no contexto", async () => {
    const { container } = render(<AttributesGrid />);

    // activate edit mode
    const toggleBtn = container.querySelector(
      'button[title="Ativar modo de edição"]',
    );
    await act(async () => {
      fireEvent.click(toggleBtn!);
    });
    // Aguarda o efeito inicial do useEditableValue (setTimeout 0) para o
    // timer não sobrescrever o valor digitado no mesmo tick.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    const forInput = getInputByAbbrev("FOR");
    expect(forInput).toBeTruthy();

    // type -2
    await act(async () => {
      fireEvent.change(forInput!, { target: { value: "-2" } });
    });
    expect(forInput!.value).toBe("-2");

    // blur in separate event
    await act(async () => {
      fireEvent.blur(forInput!);
    });

    // verify context received -2
    const calls = updateAttrFn.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    // last call should have updated FOR to -2
    const lastFn = calls[calls.length - 1][0] as Function;
    const result = lastFn(attrsRef.current);
    const forAttr = result.find((a: { id: string }) => a.id === "FOR");
    expect(forAttr.value).toBe(-2);
  });

  it("NEGATIVE_THREE_PERSISTS: digitar '-3' em VIG e blur confirma valor -3 no contexto", async () => {
    const { container } = render(<AttributesGrid />);

    const toggleBtn = container.querySelector(
      'button[title="Ativar modo de edição"]',
    );
    await act(async () => {
      fireEvent.click(toggleBtn!);
    });
    // Aguarda o efeito inicial do useEditableValue (setTimeout 0) para o
    // timer não sobrescrever o valor digitado no mesmo tick.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    const vigInput = getInputByAbbrev("VIG");
    expect(vigInput).toBeTruthy();

    await act(async () => {
      fireEvent.change(vigInput!, { target: { value: "-3" } });
    });
    expect(vigInput!.value).toBe("-3");

    await act(async () => {
      fireEvent.blur(vigInput!);
    });

    const calls = updateAttrFn.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    const lastFn = calls[calls.length - 1][0] as Function;
    const result = lastFn(attrsRef.current);
    const vigAttr = result.find((a: { id: string }) => a.id === "VIG");
    expect(vigAttr.value).toBe(-3);
  });

  it("OUTSIDE_OFFICIAL_LIMITS: digitar '-50' e '21' persiste exatamente com aviso acessível não bloqueante da faixa -5..20 e debilitado para -50", async () => {
    const { container } = render(<AttributesGrid />);

    const toggleBtn = container.querySelector(
      'button[title="Ativar modo de edição"]',
    );
    await act(async () => {
      fireEvent.click(toggleBtn!);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    // -50 em FOR
    const forInput = getInputByAbbrev("FOR");
    expect(forInput).toBeTruthy();
    await act(async () => {
      fireEvent.change(forInput!, { target: { value: "-50" } });
    });
    await act(async () => {
      fireEvent.blur(forInput!);
    });
    const callsForCount = updateAttrFn.mock.calls.length;
    expect(callsForCount).toBeGreaterThan(0);
    const lastFnFor = updateAttrFn.mock.calls[callsForCount - 1][0] as Function;
    const resultFor = lastFnFor(attrsRef.current);
    const forAttr = resultFor.find((a: { id: string }) => a.id === "FOR");
    expect(forAttr.value).toBe(-50);

    // 21 em AGI
    const agiInput = getInputByAbbrev("AGI");
    expect(agiInput).toBeTruthy();
    await act(async () => {
      fireEvent.change(agiInput!, { target: { value: "21" } });
    });
    await act(async () => {
      fireEvent.blur(agiInput!);
    });
    const callsAgi = updateAttrFn.mock.calls;
    expect(callsAgi.length).toBeGreaterThan(callsForCount);
    const lastFnAgi = callsAgi[callsAgi.length - 1][0] as Function;
    const resultAgi = lastFnAgi(attrsRef.current);
    const agiAttr = resultAgi.find((a: { id: string }) => a.id === "AGI");
    expect(agiAttr.value).toBe(21);

    // Aviso acessível não bloqueante: role="status" ou aria-live, com texto
    // mencionando a faixa de referência -5..20 e o termo "debilitado" para -50.
    const warnings = container.querySelectorAll(
      '[role="status"], [aria-live="polite"], [aria-live="assertive"]',
    );
    const warningText = Array.from(warnings)
      .map((el) => (el as HTMLElement).textContent || "")
      .join(" ");
    expect(warningText).toMatch(/-5\s*(\.\.|a|–|até|-)\s*20/);
    expect(warningText.toLowerCase()).toContain("debilitado");
  });

  it("BASE_OUT_OF_RANGE_WITH_BONUS_MASQUERADES_TOTAL: base -50 com bonus +50 produz total 0 mas ainda exibe aviso de debilitação pela base fora da faixa", async () => {
    const { container } = render(<AttributesGrid />);

    const toggleBtn = container.querySelector(
      'button[title="Ativar modo de edição"]',
    );
    await act(async () => {
      fireEvent.click(toggleBtn!);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    // Set base -50 on FOR
    const forInput = getInputByAbbrev("FOR");
    expect(forInput).toBeTruthy();
    await act(async () => {
      fireEvent.change(forInput!, { target: { value: "-50" } });
    });
    await act(async () => {
      fireEvent.blur(forInput!);
    });

    // Verify base persisted as -50
    const callsCount = updateAttrFn.mock.calls.length;
    expect(callsCount).toBeGreaterThan(0);
    const lastFn = updateAttrFn.mock.calls[callsCount - 1][0] as Function;
    const result = lastFn(attrsRef.current);
    const forAttr = result.find((a: { id: string }) => a.id === "FOR");
    expect(forAttr.value).toBe(-50);

    // Set bonus 50 on FOR (+rejected by /^-?\d+$/, type without sign)
    const bonusInput = document.querySelector(
      "input#FOR-bonus",
    ) as HTMLInputElement;
    expect(bonusInput).toBeTruthy();
    await act(async () => {
      fireEvent.change(bonusInput!, { target: { value: "50" } });
    });
    await act(async () => {
      fireEvent.blur(bonusInput!);
    });

    // Bonus accepted by regex — confirm input reflects typed value
    expect(bonusInput.value).toBe("50");

    // Total must be 0 in DOM (base -50 + bonus 50)
    const total = container.querySelector(
      '[data-attribute-card="FOR"] [data-attribute-total]',
    );
    expect(total?.textContent?.trim()).toBe("0");

    // Total is now 0 (in range), but warning must still show because base is out of range
    const warnings = container.querySelectorAll(
      '[role="status"], [aria-live="polite"], [aria-live="assertive"]',
    );
    const warningText = Array.from(warnings)
      .map((el) => (el as HTMLElement).textContent || "")
      .join(" ");
    expect(warningText).toMatch(/-5\s*(\.|a|–|até|-)\s*20/);
    expect(warningText.toLowerCase()).toContain("debilitado");
    // Warning should reference "base" since base is the out-of-range component
    expect(warningText.toLowerCase()).toContain("base");
  });

  it("PRECISION_OVERFLOW: ficha legada com base segura + bônus seguro produz soma insegura e deve ser rejeitada", async () => {
    const { container } = render(<AttributesGrid />);

    const toggleBtn = container.querySelector(
      'button[title="Ativar modo de edição"]',
    );
    await act(async () => {
      fireEvent.click(toggleBtn!);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    // Ficha legada: base = 4503599627370495 (seguro isoladamente, custo PP = 2*base = 9007199254740990, ainda seguro)
    const BASE_SAFE = 4503599627370495;
    const forInput = getInputByAbbrev("FOR");
    expect(forInput).toBeTruthy();
    await act(async () => {
      fireEvent.change(forInput!, { target: { value: String(BASE_SAFE) } });
    });
    await act(async () => {
      fireEvent.blur(forInput!);
    });

    // Base deve persistir
    const baseCalls = updateAttrFn.mock.calls;
    expect(baseCalls.length).toBeGreaterThan(0);
    const lastBaseFn = baseCalls[baseCalls.length - 1][0] as Function;
    const baseResult = lastBaseFn(attrsRef.current);
    const forAttrBase = baseResult.find((a: { id: string }) => a.id === "FOR");
    expect(forAttrBase.value).toBe(BASE_SAFE);
    const callsBeforeBonus = updateAttrFn.mock.calls.length;

    // Aplicar bônus = 4503599627370497 (seguro isoladamente)
    // Soma: BASE_SAFE + BONUS_SAFE = 9007199254740992 > MAX_SAFE_INTEGER (inseguro)
    const BONUS_SAFE = 4503599627370497;
    const bonusInput = document.querySelector(
      "input#FOR-bonus",
    ) as HTMLInputElement;
    expect(bonusInput).toBeTruthy();
    await act(async () => {
      fireEvent.change(bonusInput!, { target: { value: String(BONUS_SAFE) } });
    });
    await act(async () => {
      fireEvent.blur(bonusInput!);
    });

    // Verificar com BigInt que a soma é insegura (estouro de precisão)
    const sumBigInt = BigInt(BASE_SAFE) + BigInt(BONUS_SAFE);
    const maxSafeBigInt = BigInt(Number.MAX_SAFE_INTEGER);
    expect(sumBigInt).toBeGreaterThan(maxSafeBigInt);

    // Combinação insegura NÃO deve gerar nova chamada updateAttrFn
    expect(updateAttrFn.mock.calls.length).toBe(callsBeforeBonus);

    // Base legada preservada (baseResult não alterado pela tentativa de bônus)
    expect(forAttrBase.value).toBe(BASE_SAFE);

    // Total NÃO deve exibir valor arredondado por overflow
    const total = container.querySelector(
      '[data-attribute-card="FOR"] [data-attribute-total]',
    );
    expect(total?.textContent?.trim()).toBe(String(BASE_SAFE));

    // Erro acessível de precisão deve ser mostrado
    const precisionErrors = container.querySelectorAll(
      '[role="status"], [aria-live="polite"]',
    );
    const errorText = Array.from(precisionErrors)
      .map((el) => (el as HTMLElement).textContent?.toLowerCase() || "")
      .join(" ");
    expect(errorText).toMatch(
      /precis[aã]o|overflow|inteiro inseguro|max safe/i,
    );
  });
});
