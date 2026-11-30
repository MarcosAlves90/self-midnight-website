/* @vitest-environment jsdom */
import { afterEach, expect, it, vi } from "vitest";
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: "Node.js/26", get locks() { return navigator.locks; } },
    configurable: true,
  });
});
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SensoryScopeOptions } from "./sensory-scope-options";

afterEach(cleanup);

it("offers only aliases bought by the current Concealment rank", () => {
  const onChange = vi.fn();
  render(<SensoryScopeOptions kind="camuflagem" rank={2} options={{}} onChange={onChange} />);
  expect(screen.queryByRole("option", { name: "Todos os sentidos visuais" })).toBeNull();
  expect(screen.queryByRole("option", { name: "Tátil" })).toBeNull();
  fireEvent.change(screen.getByRole("combobox", { name: "Sentido usado no encontro" }), { target: { value: "normal-sight" } });
  expect(onChange).toHaveBeenCalledWith({ encounterSensoryScope: "normal-sight" });
});

it("does not silently reprice a visual effect when choosing the sense", () => {
  const onChange = vi.fn();
  const { rerender } = render(<SensoryScopeOptions kind="sentido-remoto" rank={3} options={{ ppCost: 1 }} onChange={onChange} />);
  expect((screen.getByRole("option", { name: "Visual (2 PP/graduação)" }) as HTMLOptionElement).disabled).toBe(true);
  rerender(<SensoryScopeOptions kind="sentido-remoto" rank={3} options={{ ppCost: 2 }} onChange={onChange} />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "visual" } });
  expect(onChange).toHaveBeenCalledWith({ ppCost: 2, encounterSensoryScope: "visual" });
});

it("requires a chosen language direction before using a one-rank purchase", () => {
  const onChange = vi.fn();
  render(<SensoryScopeOptions kind="compreender" rank={1} options={{ selections: { idiomas: 1 } }} onChange={onChange} />);
  expect(screen.queryByRole("option", { name: "Ler idiomas compreendidos" })).toBeNull();
  fireEvent.change(screen.getByRole("combobox", { name: "Uso dos idiomas no encontro" }), { target: { value: "understand-language" } });
  expect(onChange).toHaveBeenCalledWith({ selections: { idiomas: 1 }, encounterSensoryScope: "understand-language" });
});
