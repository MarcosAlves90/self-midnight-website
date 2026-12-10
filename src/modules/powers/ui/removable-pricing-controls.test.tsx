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

  it("shows the discount for the array and lets the user edit it", () => {
    const onChange = vi.fn();
    render(
      <RemovablePricingControls
        power={{
          ...power,
          alternatives: [{ ...power, id: "alt", modifiers: [] }],
        }}
        onChange={onChange}
      />,
    );
    expect(
      screen.getByText("12 PP antes da falha · 3 PP de desconto · 9 PP final"),
    ).toBeTruthy();
    const input = screen.getByRole("combobox", {
      name: "Removibilidade do conjunto",
    });
    fireEvent.change(input, { target: { value: "easy" } });
    expect(onChange).toHaveBeenCalledWith("easy", false);
    expect(screen.getByRole("checkbox")).toBeTruthy();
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

it("does not promote or discard an imported member-level flaw implicitly", () => {
  const alternative = { ...power, id: "alt", name: "Imported", rank: 12 };
  const { result } = renderHook(() =>
    usePowerBuilder({ ...power, alternatives: [alternative] }),
  );
  const original = result.current.previewPower;
  act(() => result.current.swapAlternativeWithPrimary("alt"));
  expect(result.current.previewPower).toEqual(original);
  act(() => result.current.updateAlternative("alt", { modifiers: [] }));
  act(() => result.current.swapAlternativeWithPrimary("alt"));
  expect(result.current.previewPower.rank).toBe(12);
  expect(result.current.previewPower.modifiers).toEqual(power.modifiers);
});

it("keeps Removable on the whole device when promoting an alternate", () => {
  const alternative = {
    ...power,
    id: "alt",
    name: "Outra opção",
    rank: 12,
    modifiers: [],
  };
  const { result } = renderHook(() =>
    usePowerBuilder({ ...power, alternatives: [alternative] }),
  );
  expect(result.current.calculateCost()).toBe(9);
  act(() => result.current.swapAlternativeWithPrimary("alt"));
  expect(
    result.current.previewPower.modifiers.map(({ modifierId }) => modifierId),
  ).toEqual(["removivel"]);
  expect(result.current.previewPower.alternatives?.[0].modifiers).toEqual([]);
  expect(result.current.calculateCost()).toBe(10);
  act(() => result.current.removeAlternative("alt"));
  expect(result.current.calculateCost()).toBe(9);
});
