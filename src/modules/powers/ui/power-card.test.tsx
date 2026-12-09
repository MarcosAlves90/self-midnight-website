/** @vitest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { PowerCard } from "./power-card";
import type { Power } from "./types";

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

const effect = EFFECTS.find(({ id }) => id === "dano")!;
const power: Power = {
  id: "lightning",
  name: "Relâmpago da Serra",
  primaryArrangementName: "Descarga",
  rank: 4,
  effects: [effect],
  descriptors: [],
  effectOptions: {
    [effect.id]: {
      customName: "Descarga elétrica",
      description: "O efeito atravessa a armadura.",
    },
  },
  modifiers: [],
  notes: "Anotar toda a regra, sem cortes.",
  alternatives: [
    {
      id: "alt",
      name: "Faísca",
      rank: 2,
      effects: [effect],
      modifiers: [],
      descriptors: [],
    },
  ],
};

afterEach(cleanup);

describe("power card", () => {
  it.each(["estendido", "blocos", "lista"] as const)(
    "opens the same details and preserves effect options in %s",
    (viewMode) => {
      render(
        <PowerCard power={power} viewMode={viewMode} isEditMode={false} />,
      );
      const article = screen.getByRole("article", { name: power.name });
      const toggle = within(article).getByRole("button", { name: /Relâmpago/ });
      expect(toggle.getAttribute("aria-expanded")).toBe("false");
      expect(
        within(article).queryByRole("button", { name: /Ações de/ }),
      ).toBeNull();
      fireEvent.click(toggle);
      expect(toggle.getAttribute("aria-expanded")).toBe("true");
      expect(screen.getByText(power.notes!)).toBeTruthy();

      const effectToggle = screen.getByRole("button", {
        name: /Descarga elétrica/,
      });
      fireEvent.click(effectToggle);
      expect(screen.getByText("O efeito atravessa a armadura.")).toBeTruthy();
      expect(screen.getByText("Alcance")).toBeTruthy();

      fireEvent.click(toggle);
      fireEvent.click(toggle);
      expect(screen.getByText("O efeito atravessa a armadura.")).toBeTruthy();
      fireEvent.click(
        screen.getByRole("button", { name: /Alternativo Faísca/ }),
      );
      expect(screen.getByRole("button", { name: /Dano/ })).toBeTruthy();
    },
  );

  it("opens the editor and confirms removal without expanding the read-only details", () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(
      <PowerCard
        power={power}
        isEditMode
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );
    const toolbar = screen.getByRole("button", { name: /Ações de Relâmpago/ });
    fireEvent.keyDown(toolbar, { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("menuitem", { name: "Editar poder" }));
    expect(onEdit).toHaveBeenCalledWith(power);
    expect(screen.queryByText(power.notes!)).toBeNull();

    fireEvent.keyDown(toolbar, { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("menuitem", { name: "Excluir poder" }));
    const prompt = screen.getByRole("alertdialog", { name: "Excluir poder?" });
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(within(prompt).getByRole("button", { name: "Cancelar" }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();

    fireEvent.keyDown(toolbar, { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("menuitem", { name: "Excluir poder" }));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Excluir poder",
      }),
    );
    expect(onDelete).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledWith(power.id);
  });
});
