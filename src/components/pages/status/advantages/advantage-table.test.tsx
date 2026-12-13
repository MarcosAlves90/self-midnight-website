// @vitest-environment jsdom
import { useState } from "react";
import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { AdvantageInstance } from "@/modules/advantages";
import AdvantageList from "./advantage-list";

vi.hoisted(() => {
  Object.defineProperty(navigator, "userAgent", {
    value: "jsdom",
    configurable: true,
  });
});
afterEach(cleanup);

const longNote =
  "Linha inicial\n" +
  "Anotação longa para consulta. ".repeat(30) +
  "\nLinha final";
const initial: AdvantageInstance[] = [
  { id: "a", advantageId: "ataque_preciso", ranks: 2, notes: longNote },
  { id: "b", advantageId: "critico_aprimorado", ranks: 1, notes: "  " },
  { id: "c", advantageId: "legacy", ranks: 3, notes: "Nota legada" },
  { id: "d", advantageId: "sorte", ranks: 2 },
];

function Example({
  editing,
  entries = initial,
  changed,
}: {
  editing?: boolean;
  entries?: AdvantageInstance[];
  changed?: (values: AdvantageInstance[]) => void;
}) {
  const [advantages, setAdvantages] = useState(entries);
  return (
    <AdvantageList
      advantages={advantages}
      skills={[]}
      violations={[]}
      onAdvantagesChange={(update) => {
        const next = typeof update === "function" ? update(advantages) : update;
        changed?.(next);
        setAdvantages(next);
      }}
      advantagePointCost={17}
      powerLevel={10}
      isEditMode={!!editing}
    />
  );
}

it.each([0, 1, 8, 20, 50])(
  "renders %s owned rows in a named region without replacing the authoritative total",
  (size) => {
    render(
      <Example
        entries={Array.from({ length: size }, (_, i) => ({
          id: `adv-${i}`,
          advantageId: "sorte",
          ranks: 1,
        }))}
      />,
    );
    const region = screen.getByRole("region", {
      name: "Lista de vantagens adquiridas",
    });
    expect(region.tabIndex).toBe(0);
    expect(
      within(region).queryAllByRole("button", { name: "Sorte" }),
    ).toHaveLength(size);
    expect(within(region).getByRole("cell", { name: "17 PP" })).toBeTruthy();
  },
);

it("filters owned advantages by accent-insensitive name without touching catalog, budget or data", () => {
  const changed = vi.fn();
  render(<Example editing changed={changed} />);
  const owned = screen.getByRole("searchbox", {
    name: "Buscar vantagens adquiridas",
  });
  const catalog = screen.getByRole("textbox", { name: "Buscar vantagens" });
  fireEvent.change(owned, { target: { value: "critico" } });
  expect(
    screen.getByRole("button", { name: "Crítico Aprimorado" }),
  ).toBeTruthy();
  expect((catalog as HTMLInputElement).value).toBe("");
  fireEvent.change(catalog, { target: { value: "equipamento" } });
  expect(screen.getByRole("option", { name: /Equipamento/ })).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Crítico Aprimorado" }),
  ).toBeTruthy();
  expect(screen.getByRole("cell", { name: "17 PP" })).toBeTruthy();
  fireEvent.change(owned, { target: { value: "no match" } });
  expect(screen.getByText("Nenhuma vantagem encontrada.")).toBeTruthy();
  expect(changed).not.toHaveBeenCalled();
});

it("consults full notes independently from descriptions and restores focus on Escape", () => {
  const changed = vi.fn();
  render(<Example changed={changed} />);
  expect(
    screen.queryByRole("button", { name: "Notas de Crítico Aprimorado" }),
  ).toBeNull();
  const name = screen.getByRole("button", {
    name: "Ataque Preciso",
  });
  fireEvent.click(name);
  const description = screen.getByRole("dialog", { name: "Ataque Preciso" });
  expect(description.textContent).toMatch(/Ignora penalidades/);
  expect(description.textContent).not.toContain("Linha inicial");
  const dismissBackgroundTooltip = (event: KeyboardEvent) => {
    if (event.key === "Escape") event.preventDefault();
  };
  document.addEventListener("keydown", dismissBackgroundTooltip, true);
  try {
    fireEvent.keyDown(description, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Ataque Preciso" })).toBeNull();
    expect(document.activeElement).toBe(name);
  } finally {
    document.removeEventListener("keydown", dismissBackgroundTooltip, true);
  }

  const noteTrigger = screen.getByRole("button", {
    name: "Notas de Ataque Preciso",
  });
  fireEvent.click(noteTrigger);
  const note = screen.getByRole("dialog", { name: "Notas de Ataque Preciso" });
  expect(note.querySelector("p")?.textContent).toBe(longNote);
  expect(within(note).queryByRole("textbox")).toBeNull();
  Object.defineProperties(note, {
    clientHeight: { value: 200 },
    scrollHeight: { value: 420 },
  });
  fireEvent.keyDown(note, { key: "PageDown" });
  expect(note.scrollTop).toBeGreaterThan(0);
  fireEvent.keyDown(note, { key: "Home" });
  expect(note.scrollTop).toBe(0);
  fireEvent.pointerDown(screen.getByRole("searchbox"));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(changed).not.toHaveBeenCalled();
});

it("adds and clears notes, preserves rank constraints and removes only the edited instance", () => {
  const changed = vi.fn();
  const { rerender } = render(<Example editing changed={changed} />);
  fireEvent.click(screen.getByRole("button", { name: "Notas de Sorte" }));
  const note = screen.getByRole("textbox", { name: "Notas de Sorte" });
  expect(document.activeElement).toBe(note);
  fireEvent.change(note, {
    target: { value: "Primeira linha\nSegunda linha" },
  });
  expect(
    changed.mock.lastCall?.[0].find(
      (entry: AdvantageInstance) => entry.id === "d",
    )?.notes,
  ).toBe("Primeira linha\nSegunda linha");
  fireEvent.change(note, { target: { value: "" } });
  expect(
    changed.mock.lastCall?.[0].find(
      (entry: AdvantageInstance) => entry.id === "d",
    )?.notes,
  ).toBeFalsy();
  fireEvent.keyDown(note, { key: "Escape" });

  fireEvent.click(
    screen.getByRole("button", { name: "Configuração de Ataque Preciso" }),
  );
  const settings = screen.getByRole("dialog", {
    name: "Configuração de Ataque Preciso",
  });
  const rank = within(settings).getByRole<HTMLInputElement>("spinbutton");
  fireEvent.change(rank, { target: { value: 100 } });
  expect(rank.value).toBe("4");
  fireEvent.click(
    within(settings).getByRole("button", { name: "Remover Ataque Preciso" }),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("button", { name: "Ataque Preciso" })).toBeNull();
  expect(
    screen.getByRole("button", {
      name: "Notas de Vantagem desconhecida: legacy",
    }),
  ).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("searchbox"));

  rerender(<Example changed={changed} />);
  expect(screen.queryByRole("button", { name: "Notas de Sorte" })).toBeNull();
  expect(
    screen.queryByRole("textbox", { name: "Buscar vantagens" }),
  ).toBeNull();
});

it("keeps a long touch press informational and opens details on a subsequent tap", () => {
  vi.useFakeTimers();
  try {
    render(<Example />);
    const trigger = screen.getByRole("button", {
      name: "Notas de Ataque Preciso",
    });
    const pointerDown = createEvent.pointerDown(trigger);
    const pointerUp = createEvent.pointerUp(trigger);
    Object.defineProperty(pointerDown, "pointerType", { value: "touch" });
    Object.defineProperty(pointerUp, "pointerType", { value: "touch" });
    fireEvent(trigger, pointerDown);
    act(() => vi.advanceTimersByTime(550));
    fireEvent(trigger, pointerUp);
    fireEvent.click(trigger);
    expect(screen.queryByRole("dialog")).toBeNull();

    act(() => vi.advanceTimersByTime(1600));
    fireEvent.click(trigger);
    expect(
      screen.getByRole("dialog", { name: "Notas de Ataque Preciso" }),
    ).toBeTruthy();
  } finally {
    vi.useRealTimers();
  }
});

it("keeps the table and editor usable for a malformed persisted note without writing on consultation", () => {
  const changed = vi.fn();
  const entries = initial.map((entry) =>
    entry.id === "b" ? { ...entry, notes: 123 as unknown as string } : entry,
  );
  const { rerender } = render(<Example entries={entries} changed={changed} />);
  const validNote = screen.getByRole("button", {
    name: "Notas de Ataque Preciso",
  });
  expect(
    screen.queryByRole("button", { name: "Notas de Crítico Aprimorado" }),
  ).toBeNull();
  fireEvent.click(validNote);
  const dialog = screen.getByRole("dialog", {
    name: "Notas de Ataque Preciso",
  });
  fireEvent.keyDown(dialog, { key: "Escape" });
  rerender(<Example entries={entries} changed={changed} editing />);
  fireEvent.click(
    screen.getByRole("button", { name: "Notas de Crítico Aprimorado" }),
  );
  const editor = screen.getByRole<HTMLTextAreaElement>("textbox", {
    name: "Notas de Crítico Aprimorado",
  });
  expect(editor.value).toBe("");
  expect(changed).not.toHaveBeenCalled();
  fireEvent.change(editor, { target: { value: "Nota corrigida" } });
  expect(
    changed.mock.lastCall?.[0].find(
      (entry: AdvantageInstance) => entry.id === "b",
    )?.notes,
  ).toBe("Nota corrigida");
});

it.each([
  { boundary: "header", coveredTop: 106 },
  { boundary: "footer", coveredTop: 386 },
])(
  "dismisses an anchor covered by the sticky $boundary and focuses the scroll region",
  ({ coveredTop }) => {
    render(<Example />);
    const region = screen.getByRole("region", {
      name: "Lista de vantagens adquiridas",
    });
    const table = within(region).getByRole<HTMLTableElement>("table");
    const trigger = screen.getByRole("button", {
      name: "Notas de Ataque Preciso",
    });
    Object.defineProperty(region, "clientHeight", { value: 320 });
    vi.spyOn(region, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 100, 480, 320),
    );
    vi.spyOn(table.tHead!, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 100, 480, 40),
    );
    vi.spyOn(table.tFoot!, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 380, 480, 40),
    );
    const triggerRect = vi
      .spyOn(trigger, "getBoundingClientRect")
      .mockReturnValue(new DOMRect(0, 240, 28, 28));

    fireEvent.click(trigger);
    expect(screen.getByRole("dialog")).toBeTruthy();
    triggerRect.mockReturnValue(new DOMRect(0, coveredTop, 28, 28));
    region.scrollTop = 12;
    fireEvent.scroll(region);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(region);
    expect(region.scrollTop).toBe(12);
  },
);
