/** @vitest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { EFFECTS } from "@/lib/powers/effects";
import { EffectModifierManager } from "./effect-modifier-manager";
import type { Modifier, ModifierInstance } from "./types";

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

const source = readFileSync(
  resolve("src/modules/powers/ui/effect-modifier-manager.tsx"),
  "utf8",
);

describe("Area modifier shape control", () => {
  it("persists the canonical Burst, Line, Cone, Cylinder, Cloud, or Perception choice through modifier options", () => {
    expect(source).toContain('inst.modifierId === "area"');
    expect(source).toContain("value={areaShape}");
    expect(source).toContain('value="burst"');
    expect(source).toContain('value="line"');
    expect(source).toContain('value="cone"');
    expect(source).toContain('value="cylinder"');
    expect(source).toContain('value="cloud"');
    expect(source).toContain('value="perception"');
    expect(source).toContain('value="shapeable"');
    expect(source).toContain('areaShape === "shapeable"');
    expect(source).toContain("30 cubic feet");
    expect(source).toContain('areaShape === "cloud"');
    expect(source).toContain('areaShape === "perception"');
    expect(source).toContain("perceptionSense");
    expect(source).toContain("areaShape");
    expect(source).toContain("onUpdateModifierOptions");
  });

  it("persists Line width allocation within the purchased Area rank budget", () => {
    expect(source).toContain("const lineWidthRank");
    expect(source).toContain('areaShape === "line"');
    expect(source).toContain('aria-label="Graduações de largura da Line"');
    expect(source).toContain("value={lineWidthRank}");
    expect(source).toContain("widthRank: Number(event.target.value)");
    expect(source).toContain("modifierRank - 1");
  });

  it("configures the textual sense used by Range Perception", () => {
    expect(source).toContain("effectOptions");
    expect(source).toContain('effectOptions?.range === "percepcao"');
    expect(source).toContain("const rangePerception");
    expect(source).toContain("Sentido da Range Perception");
    expect(source).toContain("perceptionSense");
  });

  it("configures the canonical Range Perception blocking mode", () => {
    expect(source).toContain("perceptionBlockMode");
    expect(source).toContain("Bloqueio da Range Perception");
    expect(source).toContain('value="concealment"');
    expect(source).toContain('value="cover"');
    expect(source).toContain("Cobertura total");
  });

  it("uses effect-specific pricing for Persistent Regeneration", () => {
    expect(source).toContain("getModifierEffectPricingDomain");
    expect(source).toContain("effect={effect}");
    expect(source).toContain("getPowerModifierIsFlatDomain");
    expect(source).toContain("getPowerModifierRankDomain");
    expect(source).toContain("isEffectRankPriced");
  });

  it("requires and persists an explicit Source for Regeneration", () => {
    expect(source).toContain('inst.modifierId === "fonte"');
    expect(source).toContain("options?.source");
    expect(source).toContain('aria-label="Fonte da Regeneração"');
    expect(source).toContain("source.trim()");
    expect(source).toContain("onUpdateModifierOptions");
  });
});

const damage = EFFECTS.find(({ id }) => id === "dano")!;
const area: Modifier = {
  id: "area",
  type: "extra",
  name: "Área",
  description: "Afeta mais de um alvo por ação.",
  costPerRank: 1,
};
const flaw: Modifier = {
  id: "test-flaw",
  type: "falha",
  name: "Limitação",
  description: "Só pode usar ao ar livre.",
  costPerRank: -1,
};

function NestedFixture() {
  const [open, setOpen] = useState(true);
  const [instances, setInstances] = useState<ModifierInstance[]>([]);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent showCloseButton={false}>
        <DialogTitle>Editor aberto</DialogTitle>
        <DialogDescription>Configuração do efeito.</DialogDescription>
        <EffectModifierManager
          effect={damage}
          effectId={damage.id}
          effectRank={4}
          effectOptions={{}}
          selectedModifierInstances={instances}
          onAddModifier={(modifier, effectId) =>
            setInstances((previous) => [
              ...previous,
              {
                id: modifier.id,
                modifierId: modifier.id,
                modifier,
                appliesTo: [effectId],
              },
            ])
          }
          onRemoveModifier={(id) =>
            setInstances((previous) =>
              previous.filter((item) => item.id !== id),
            )
          }
          onUpdateModifierOptions={(id, options) =>
            setInstances((previous) =>
              previous.map((item) =>
                item.id === id ? { ...item, options } : item,
              ),
            )
          }
          availableExtras={[area]}
          availableFlaws={[flaw]}
        />
      </DialogContent>
    </Dialog>
  );
}

it("Escape closes only the nested modifier dialog and restores focus to its trigger", async () => {
  render(<NestedFixture />);
  const trigger = screen.getByRole("button", {
    name: "Adicionar modificadores",
  });
  fireEvent.click(trigger);
  expect(
    screen.getByRole("dialog", { name: "Adicionar modificadores" }),
  ).toBeTruthy();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(
    screen.queryByRole("dialog", { name: "Adicionar modificadores" }),
  ).toBeNull();
  expect(screen.getByRole("dialog", { name: "Editor aberto" })).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(trigger));
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog", { name: "Editor aberto" })).toBeNull();
});

it("searches descriptions, preserves live effect options, and removes the selected modifier", async () => {
  render(<NestedFixture />);
  fireEvent.click(
    screen.getByRole("button", { name: "Adicionar modificadores" }),
  );
  const dialog = screen.getByRole("dialog", {
    name: "Adicionar modificadores",
  });
  const scope = within(dialog);
  fireEvent.click(scope.getByRole("button", { name: "Falhas" }));
  expect(
    scope
      .getByRole("button", { name: /Limitação/ })
      .getAttribute("aria-describedby"),
  ).toBeTruthy();
  const search = scope.getByRole("searchbox", { name: "Buscar modificador" });
  fireEvent.change(search, { target: { value: "inexistente" } });
  expect(await scope.findByRole("status")).toBeTruthy();
  fireEvent.change(search, { target: { value: "ar livre" } });
  expect(await scope.findByRole("button", { name: /Limitação/ })).toBeTruthy();
  fireEvent.change(search, { target: { value: "" } });
  fireEvent.click(scope.getByRole("button", { name: "Extras" }));
  fireEvent.click(await scope.findByRole("button", { name: /Área/ }));

  const shape = scope.getByRole("combobox", {
    name: /Forma da área/i,
  }) as HTMLSelectElement;
  fireEvent.change(shape, { target: { value: "line" } });
  expect(shape.value).toBe("line");
  expect(
    scope.getByRole("combobox", { name: "Graduações de largura da Line" }),
  ).toBeTruthy();
  fireEvent.click(scope.getByRole("button", { name: "Remover Área" }));
  expect(scope.queryByRole("combobox", { name: /Forma da área/i })).toBeNull();
  expect(scope.getByText("Nenhum modificador neste efeito.")).toBeTruthy();
});
