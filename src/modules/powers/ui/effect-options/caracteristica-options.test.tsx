// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { EffectOptions } from "../types";
import { CaracteristicaOptions } from "./caracteristica-options";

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

afterEach(cleanup);

function Harness({ initial = {} }: { initial?: EffectOptions }) {
  const [options, setOptions] = React.useState(initial);
  return (
    <CaracteristicaOptions options={options} rank={3} onChange={setOptions} />
  );
}

it("adds a skill without dropping a previous ability and links a real reduction", () => {
  render(<Harness initial={{ selections: { FOR: 3 }, ppCost: 2 }} />);
  fireEvent.click(
    screen.getByRole("button", { name: "Adicionar característica" }),
  );
  const first = screen.getByRole("group", { name: "Aumento 1" });
  const second = screen.getByRole("group", { name: "Aumento 2" });
  fireEvent.change(within(second).getByLabelText("Característica"), {
    target: { value: "INTIMIDACAO" },
  });
  expect(
    (within(first).getByLabelText("Característica") as HTMLSelectElement).value,
  ).toBe("FOR");
  expect(
    (within(second).getByLabelText("Característica") as HTMLSelectElement)
      .value,
  ).toBe("INTIMIDACAO");
  fireEvent.click(
    within(first).getByRole("button", { name: "Adicionar redução" }),
  );
  fireEvent.change(within(first).getByLabelText("Característica diminuída"), {
    target: { value: "VIG" },
  });
  expect(within(first).getByText(/Redução fixa: −2 PP/)).toBeTruthy();
  expect(within(second).queryByRole("option", { name: "Vigor" })).toBeNull();
});

it("asks for a specialty on advantages whose scope requires a choice", () => {
  render(<Harness />);
  fireEvent.click(
    screen.getByRole("button", { name: "Adicionar característica" }),
  );
  fireEvent.change(screen.getByLabelText("Característica"), {
    target: { value: "esforco_supremo" },
  });
  expect(
    (screen.getByLabelText("Especialidade ou uso") as HTMLInputElement)
      .required,
  ).toBe(true);
  expect((screen.getByLabelText("Graduação") as HTMLInputElement).value).toBe(
    "1",
  );
});

it("keeps two distinct specialties when the editor is reopened and one is changed", () => {
  const initial: EffectOptions = {
    enhancedTraitRows: [
      {
        id: "a",
        traitId: "esforco_supremo",
        rank: 1,
        reductions: [],
        specialty: "Acrobacia",
      },
      {
        id: "b",
        traitId: "esforco_supremo",
        rank: 1,
        reductions: [],
        specialty: "Fortitude",
      },
    ],
  };
  render(<Harness initial={JSON.parse(JSON.stringify(initial))} />);
  const fields = screen.getAllByLabelText<HTMLInputElement>(
    "Especialidade ou uso",
  );
  expect(fields.map(({ value }) => value)).toEqual(["Acrobacia", "Fortitude"]);
  // A temporary duplicate while typing must remain editable until the user fixes it.
  fireEvent.change(fields[1], { target: { value: "Acrobacia" } });
  fireEvent.change(fields[1], { target: { value: "Vontade" } });
  expect(
    screen
      .getAllByLabelText<HTMLInputElement>("Especialidade ou uso")
      .map(({ value }) => value),
  ).toEqual(["Acrobacia", "Vontade"]);
});
