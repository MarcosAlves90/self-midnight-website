// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NativeSelect } from "./native-select";

// The global Web Locks test shim replaces the Navigator prototype.
vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: navigator.userAgent ?? "Vitest" },
    configurable: true,
  });
});

afterEach(cleanup);

describe("NativeSelect", () => {
  it("preserves labeling, native change events, form values and layout", () => {
    const onChange = vi.fn();
    render(
      <form aria-label="Filtros">
        <label htmlFor="scope">Escopo</label>
        <NativeSelect
          id="scope"
          name="scope"
          className="h-11 w-full sm:w-48"
          defaultValue="party"
          onChange={onChange}
        >
          <option value="party">Grupo</option>
          <option value="all">Todos</option>
        </NativeSelect>
      </form>,
    );
    const field = screen.getByRole<HTMLSelectElement>("combobox", {
      name: "Escopo",
    });
    expect(field.tagName).toBe("SELECT");
    expect(field.parentElement?.classList.contains("sm:w-48")).toBe(true);
    fireEvent.change(field, { target: { value: "all" } });
    expect(onChange).toHaveBeenCalledOnce();
    expect(
      new FormData(screen.getByRole<HTMLFormElement>("form")).get("scope"),
    ).toBe("all");
  });
  it("keeps an implicit label valid without nesting a block element", () => {
    render(
      <label>
        Canal
        <NativeSelect defaultValue="general">
          <option value="general">Geral</option>
        </NativeSelect>
      </label>,
    );
    const select = screen.getByRole<HTMLSelectElement>("combobox", {
      name: "Canal",
    });
    expect(select.labels?.[0]?.textContent).toContain("Canal");
    expect(select.parentElement?.tagName).toBe("SPAN");
  });
});
