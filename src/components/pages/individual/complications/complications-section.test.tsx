// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Complication } from "@/lib/types/character";

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { COMPLICATION_CATALOG } from "./complication-catalog";

vi.hoisted(() => {
  if (typeof navigator.userAgent !== "string") Object.defineProperty(navigator, "userAgent", { value: "Vitest jsdom" });
});

const updateIdentity = vi.fn();
let currentComplications: Complication[] = [];
let notifyComplications = () => {};


vi.mock("@/contexts/IdentityContext", () => ({
  useIdentityActions: () => ({
    updateIdentity,
    getField: () => currentComplications,
    subscribeToField: () => () => undefined,
  }),
}));

vi.mock("@/hooks/use-identity-field", async () => {
  const { useSyncExternalStore } = await import("react");
  return { useIdentityField: () => useSyncExternalStore(
    (callback) => { notifyComplications = callback; return () => { notifyComplications = () => {}; }; },
    () => currentComplications,
    () => currentComplications,
  ) };
});

vi.mock("@/components/ui/tip", () => ({
  Tip: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

import { ComplicationsSection } from "./complications-section";

function complication(
  id: string,
  name: string,
  description = "Descrição suficiente",
): Complication {
  return { id, name, description };
}

function renderSection(complications: Complication[]) {
  currentComplications = complications;
  return renderToStaticMarkup(<ComplicationsSection />);
}

describe("ComplicationsSection approval status", () => {
  it("shows the approved state when the canonical minimum is met", () => {
    const markup = renderSection([
      complication("motivation", "Motivação: Justiça"),
      complication("identity", "Identidade"),
    ]);

    expect(markup).toContain('data-approval-status="approved"');
    expect(markup).toContain("Ficha aprovada");
    expect(markup).toContain("2/2 complicações válidas");
  });

  it("shows actionable pending guidance for incomplete complications", () => {
    const markup = renderSection([
      complication("motivation", "Motivação: Justiça"),
      complication("incomplete", "Identidade", "  "),
    ]);

    expect(markup).toContain('data-approval-status="pending"');
    expect(markup).toContain("Ficha pendente");
    expect(markup).toContain("1/2 complicações válidas");
    expect(markup).toContain("Mínimo 2 complicações válidas");
  });
});

afterEach(() => { cleanup(); updateIdentity.mockClear(); });

describe("ComplicationsSection authoring", () => {
  it("preserves all 28 distinct labels and provides grouped, persistent help without changing drafts", () => {
    currentComplications = [];
    render(<ComplicationsSection />);
    expect(COMPLICATION_CATALOG).toHaveLength(28);
    expect(new Set(COMPLICATION_CATALOG.map((item) => item.name)).size).toBe(28);
    const select = screen.getByLabelText("Tipo");
    expect(select.querySelector('optgroup[label="Motivações"]')?.children).toHaveLength(8);
    expect(select.querySelector('optgroup[label="Outras complicações"]')?.children).toHaveLength(20);
    const input = screen.getByLabelText("Descrição");
    fireEvent.change(input, { target: { value: "Primeira linha\nSegunda linha!" } });
    fireEvent.change(select, { target: { value: "Motivação: Responsabilidade" } });
    const selected = COMPLICATION_CATALOG.find((item) => item.name === "Motivação: Responsabilidade")!;
    expect(screen.getByText(selected.definition)).toBeTruthy();
    expect(document.getElementById(input.getAttribute("aria-describedby")!)?.textContent).toContain(selected.guidance);
    const summary = screen.getByText("Exemplo de preenchimento");
    expect(summary.closest("details")?.open).toBe(false);
    fireEvent.click(summary);
    expect(screen.getByText(selected.example)).toBeTruthy();
    expect((input as HTMLTextAreaElement).value).toBe("Primeira linha\nSegunda linha!");
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(updateIdentity).toHaveBeenCalledTimes(1);
    expect(updateIdentity).toHaveBeenCalledWith("complications", [{
      id: expect.any(String), name: selected.name, description: "Primeira linha\nSegunda linha!",
    }]);
  });

  it("keeps unknown labels editable, skips composing IME and cancels without saving", () => {
    const legacy = complication("legacy", "Tipo antigo", "Texto original\nLinha 2");
    const other = complication("other", "Honra");
    currentComplications = [legacy, other];
    render(<ComplicationsSection />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Tipo antigo" }));
    expect((screen.getByLabelText("Tipo") as HTMLSelectElement).value).toBe(legacy.name);
    expect(screen.getByText("Complicação personalizada já registrada na ficha.")).toBeTruthy();
    const input = screen.getByLabelText("Descrição");
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: "Novo\nTexto" } });
    fireEvent.compositionStart(input);
    fireEvent.click(screen.getByRole("button", { name: "Atualizar" }));
    expect(updateIdentity).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(updateIdentity).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Editar Tipo antigo" }));
    expect((input as HTMLTextAreaElement).value).toBe(legacy.description);
    fireEvent.change(input, { target: { value: "  " } });
    expect((screen.getByRole("button", { name: "Atualizar" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(input, { target: { value: "Novo\nTexto!" } });
    fireEvent.click(screen.getByRole("button", { name: "Atualizar" }));
    expect(updateIdentity).toHaveBeenCalledWith("complications", [{ ...legacy, description: "Novo\nTexto!" }, other]);
    fireEvent.click(screen.getByRole("button", { name: "Remover Honra" }));
    expect(updateIdentity).toHaveBeenLastCalledWith("complications", [legacy]);
  });

  it("can return to the original legacy type after trying a catalog type", () => {
    const legacy = complication("legacy", "Tipo de campanha antigo", "Original");
    currentComplications = [legacy];
    render(<ComplicationsSection />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Tipo de campanha antigo" }));
    const select = screen.getByLabelText("Tipo") as HTMLSelectElement;
    const input = screen.getByLabelText("Descrição") as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: "Rascunho\nSegunda linha" } });
    fireEvent.change(select, { target: { value: "Honra" } });
    expect(select.value).toBe("Honra");
    expect(screen.getByText("Um código de conduta restringe o que o herói aceita fazer.")).toBeTruthy();
    expect([...select.options].some((option) => option.value === legacy.name)).toBe(true);
    fireEvent.change(select, { target: { value: legacy.name } });
    expect(select.value).toBe(legacy.name);
    expect(screen.getByText("Complicação personalizada já registrada na ficha.")).toBeTruthy();
    expect(input.value).toBe("Rascunho\nSegunda linha");
    fireEvent.click(screen.getByRole("button", { name: "Atualizar" }));
    expect(updateIdentity).toHaveBeenCalledTimes(1);
    expect(updateIdentity).toHaveBeenCalledWith("complications", [{
      ...legacy, description: "Rascunho\nSegunda linha",
    }]);
  });

  it("keeps the draft without overwriting a surviving duplicate after a canonical refresh", () => {
    const a = complication("legacy", "Honra", "Original");
    const b = complication("legacy", "Fama", "Outro registro");
    currentComplications = [a, b];
    render(<ComplicationsSection />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Honra" }));
    const textarea = screen.getByLabelText("Descrição") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "Rascunho não salvo" } });
    currentComplications = [{ ...b }];
    act(() => notifyComplications());
    expect(textarea.value).toBe("Rascunho não salvo");
    expect((screen.getByRole("button", { name: "Atualizar" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/A complicação mudou/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Atualizar" }));
    expect(updateIdentity).not.toHaveBeenCalled();
  });

  it("reports distinct counts and missing motivation only in the upper status", () => {
    const markup = renderSection([
      complication("1", "Honra"), complication("1", "Honra"), complication("2", "Identidade"),
      complication("3", "Fama"), complication("4", "Motivação: Justiça", " "),
    ]);
    expect(markup).toContain("3/2 complicações válidas");
    expect(markup).toContain("Motivação ausente");
    expect(markup.match(/Adicione uma Motivação/g)).toHaveLength(1);
    expect(markup).not.toContain("Mínimo 2 complicações válidas");
  });
});
