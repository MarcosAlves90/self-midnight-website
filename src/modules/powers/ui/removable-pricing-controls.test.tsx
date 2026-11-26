// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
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

import type { Power } from "./types";
import { RemovablePricingControls } from "./removable-pricing-controls";
import { usePowerBuilder } from "./use-power-builder";

const power: Power = {
  id: "power",
  name: "Traje simples",
  rank: 11,
  descriptors: [],
  effects: [
    {
      id: "dano",
      name: "Dano",
      description: "",
      category: "ataque",
      action: "padrao",
      range: "perto",
      duration: "instantaneo",
      baseCost: 1,
    },
  ],
  modifiers: [
    {
      id: "flaw",
      modifierId: "removivel",
      modifier: {
        id: "removivel",
        name: "Removível",
        description: "",
        type: "falha",
        costPerRank: -1,
        isFlat: true,
      },
      options: { removableMode: "normal" },
    },
  ],
};

afterEach(cleanup);

describe("Removable pricing controls", () => {
  it("shows one sheet price and lets the user choose easily removable or indestructible", () => {
    const onChange = vi.fn();
    render(<RemovablePricingControls power={power} onChange={onChange} />);
    expect(
      screen.getByText("11 PP antes da falha · 3 PP de desconto · 8 PP final"),
    ).toBeTruthy();
    fireEvent.change(
      screen.getByRole("combobox", { name: "Removibilidade do poder" }),
      { target: { value: "easy" } },
    );
    expect(onChange).toHaveBeenCalledWith("easy", false);
    fireEvent.click(screen.getByRole("checkbox", { name: "Indestrutível" }));
    expect(onChange).toHaveBeenCalledWith("normal", true);
  });

  it("labels array pricing unsupported, retaining the stored selection", () => {
    render(
      <RemovablePricingControls
        power={{ ...power, alternatives: [{ ...power, id: "alt" }] }}
        onChange={vi.fn()}
      />,
    );
    expect(
      screen.getByText("Desconto não calculado para poderes com alternativas."),
    ).toBeTruthy();
    expect(
      (screen.getByRole("option", { name: "Removível" }) as HTMLOptionElement)
        .disabled,
    ).toBe(true);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});

it("recalculates the editor total and stores a single whole-power flaw", () => {
  const { result } = renderHook(() => usePowerBuilder(power));
  expect(result.current.calculateCost()).toBe(8);
  act(() => result.current.setRemovability("easy", true));
  expect(result.current.calculateCost()).toBe(6);
  expect(result.current.previewPower.modifiers).toMatchObject([
    {
      id: "flaw",
      modifierId: "removivel",
      options: { removableMode: "easy", indestructible: true },
    },
  ]);
  expect(result.current.previewPower.modifiers[0].appliesTo).toBeUndefined();
  act(() => result.current.setRemovability(null, false));
  expect(result.current.calculateCost()).toBe(11);
  expect(result.current.previewPower.modifiers).toEqual([]);
});
