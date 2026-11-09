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

// Mutable ref used by both the mock factory and assertions so tests observe
// live updates instead of a stale snapshot captured at module evaluation time.
const attrsRef = vi.hoisted(() => ({
  current: [] as { id: string; name: string; abbreviation: string; color: string; value: number; type: "attribute"; description?: string }[],
}));

let updateAttrFn = vi.fn();
let markDirtyFn = vi.fn();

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
  }),
}));

vi.mock("next/dynamic", () => ({
  default: (m: unknown) => m,
  __esModule: true,
}));

describe("ATTRIBUTE_NEGATIVE_UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    attrsRef.current = [
      { id: "FOR", name: "Força", abbreviation: "FOR", color: "red", value: 0, type: "attribute" },
      { id: "VIG", name: "Vigor", abbreviation: "VIG", color: "green", value: 0, type: "attribute" },
      { id: "AGI", name: "Agilidade", abbreviation: "AGI", color: "amber", value: 0, type: "attribute" },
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

  it("ENABLE_EDIT_MODE: botão com título 'Ativar modo de edição' habilita inputs", () => {
    const { container } = render(<AttributesGrid />);

    // edit toggle button should be present with inactive title
    const toggleBtn = container.querySelector('button[title="Ativar modo de edição"]');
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
    const toggleBtn = container.querySelector('button[title="Ativar modo de edição"]');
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

    const toggleBtn = container.querySelector('button[title="Ativar modo de edição"]');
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

  it("CLAMP_NEGATIVE_SIX: digitar '-6' deve limitar a -5 após blur", async () => {
    const { container } = render(<AttributesGrid />);

    const toggleBtn = container.querySelector('button[title="Ativar modo de edição"]');
    await act(async () => {
      fireEvent.click(toggleBtn!);
    });
    // Aguarda o efeito inicial do useEditableValue (setTimeout 0) para o
    // timer não sobrescrever o valor digitado no mesmo tick.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    const agiInput = getInputByAbbrev("AGI");
    expect(agiInput).toBeTruthy();

    await act(async () => {
      fireEvent.change(agiInput!, { target: { value: "-6" } });
    });

    await act(async () => {
      fireEvent.blur(agiInput!);
    });

    const calls = updateAttrFn.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    const lastFn = calls[calls.length - 1][0] as Function;
    const result = lastFn(attrsRef.current);
    const agiAttr = result.find((a: { id: string }) => a.id === "AGI");
    expect(agiAttr.value).toBe(-5);
  });

  it("CLAMP_POSITIVE_TWENTY_ONE: digitar '21' deve limitar a 20 após blur", async () => {
    const { container } = render(<AttributesGrid />);

    const toggleBtn = container.querySelector('button[title="Ativar modo de edição"]');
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

    await act(async () => {
      fireEvent.change(forInput!, { target: { value: "21" } });
    });

    await act(async () => {
      fireEvent.blur(forInput!);
    });

    const calls = updateAttrFn.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    const lastFn = calls[calls.length - 1][0] as Function;
    const result = lastFn(attrsRef.current);
    const forAttr = result.find((a: { id: string }) => a.id === "FOR");
    expect(forAttr.value).toBe(20);
  });
});
