// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Checkbox } from "./checkbox";

vi.hoisted(() => {
  const navigator = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    value: { ...navigator, userAgent: navigator.userAgent ?? "Vitest" },
    configurable: true,
  });
});

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("retains checkbox state, implicit labeling and native form data", () => {
  function Form() {
    const [checked, setChecked] = useState(false);
    return (
      <form aria-label="Campanha">
        <label>
          <Checkbox
            name="published"
            checked={checked}
            onCheckedChange={(next) => setChecked(next === true)}
          />
          Publicar
        </label>
      </form>
    );
  }
  render(<Form />);
  const checkbox = screen.getByRole("checkbox", { name: "Publicar" });
  expect(checkbox.getAttribute("aria-checked")).toBe("false");
  fireEvent.click(checkbox);
  expect(checkbox.getAttribute("aria-checked")).toBe("true");
  const form = screen.getByRole<HTMLFormElement>("form");
  expect(new FormData(form).get("published")).toBe("on");
});
