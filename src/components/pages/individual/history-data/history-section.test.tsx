/**
 * @vitest-environment jsdom
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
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
const mock = vi.hoisted(() => ({
  history: "",
  updateIdentity: vi.fn(),
  markFieldDirty: vi.fn(),
}));
vi.mock("@/hooks/use-identity-field", () => ({
  useIdentityField: () => mock.history,
}));
vi.mock("@/contexts/IdentityContext", () => ({
  useIdentityActions: () => ({
    updateIdentity: mock.updateIdentity,
    markFieldDirty: mock.markFieldDirty,
  }),
}));

import { HistorySection } from "./history-section";

afterEach(cleanup);

describe("leitura da história", () => {
  it("mostra o texto completo, incluindo alterações feitas no cartão", () => {
    mock.history = "Começo da história.";
    render(<HistorySection />);
    const story = "Uma história longa.\n\nO último parágrafo.";
    fireEvent.change(
      screen.getByRole("textbox", { name: "História do personagem" }),
      { target: { value: story } },
    );
    const trigger = screen.getByRole("button", {
      name: "Ler história completa",
    });
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "História completa" });
    const reading = within(dialog).getByRole("region", {
      name: "Texto da história",
    });
    expect(reading.textContent).toBe(story);
    expect(document.activeElement).toBe(reading);
    fireEvent.click(within(dialog).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("explica quando não há texto para ler", () => {
    mock.history = "";
    render(<HistorySection />);
    fireEvent.click(
      screen.getByRole("button", { name: "Ler história completa" }),
    );
    expect(screen.getByText("Nenhuma história escrita.")).toBeTruthy();
  });
});
