// @vitest-environment jsdom
import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: {
      ...navigator,
      userAgent: "Node.js/26",
      get locks() {
        return navigator.locks;
      },
    },
    configurable: true,
  });
});
import {
  defaultSceneSearchOptions,
  resolveSceneSearch,
} from "@/modules/skill-resolution/domain/search-scene";
import { SceneSearchFields } from "./scene-search-fields";

function Harness() {
  const [search, setSearch] = useState(defaultSceneSearchOptions);
  return (
    <>
      <SceneSearchFields value={search} onChange={setSearch} />
      <output aria-label="CD atual">{resolveSceneSearch(search).dc}</output>
    </>
  );
}
describe("search scene controls", () => {
  it("updates the target DC and uses the chosen area units to show estimated time", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Dificuldade da busca"), {
      target: { value: "well-hidden" },
    });
    fireEvent.change(screen.getByLabelText("CD definida pelo mestre"), {
      target: { value: "30" },
    });
    expect(screen.getByLabelText("CD atual").textContent).toBe("30");
    fireEvent.change(screen.getByLabelText("Área vasculhada (opcional)"), {
      target: { value: "60" },
    });
    expect(screen.getByText("Tempo estimado: 1 minuto.")).toBeDefined();
    fireEvent.change(screen.getByLabelText("Unidade"), {
      target: { value: "square-yards" },
    });
    expect(screen.getByText("Tempo estimado: 4 minutos.")).toBeDefined();
    fireEvent.change(screen.getByLabelText("CD definida pelo mestre"), {
      target: { value: "24" },
    });
    expect(screen.getByLabelText("CD atual").textContent).toBe("25");
    expect(screen.getByText(/até corrigir/i)).toBeDefined();
  });
});
