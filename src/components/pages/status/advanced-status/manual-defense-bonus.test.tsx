// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  // vitest.setup spreads jsdom's navigator, omitting its inherited userAgent.
  Object.defineProperty(globalThis.navigator, "userAgent", {
    value: "Vitest",
    configurable: true,
    enumerable: true,
  });
});

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ManualDefenseBonus } from "./manual-defense-bonus";

afterEach(cleanup);

const setup = (value: number, isEditMode = true) => {
  const onCommit = vi.fn(() => true);
  render(
    <>
    <span id="manual-help" hidden>Ajuste excepcional que não compra graduações nem consome PP.</span>
    <ManualDefenseBonus
      title="Resistência"
      value={value}
      isEditMode={isEditMode}
      targetKey="synthetic"
      describedBy="manual-help"
      onCommit={onCommit}
    >
      {(control, details) => (
        <>
          {control}
          {details}
        </>
      )}
    </ManualDefenseBonus>
    </>,
  );
  return onCommit;
};

describe("manual defense bonus editor", () => {
  it("saves a signed adjustment once and retains its field description", () => {
    const commit = setup(0);
    const input = screen.getByRole("textbox", {
      name: "Bônus manual: Resistência",
    });
    fireEvent.change(input, { target: { value: "-2" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.blur(input);
    expect(commit.mock.calls).toEqual([[-2]]);
    expect(input.getAttribute("aria-describedby")).toBe("manual-help");
    expect(document.getElementById("manual-help")?.textContent).toMatch(/não compra graduações nem consome PP/);
    expect(input.closest("details")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("rejects decimal/malformed/out-of-range edits and restores the current value", () => {
    const commit = setup(3);
    const input = screen.getByRole("textbox", {
      name: "Bônus manual: Resistência",
    }) as HTMLInputElement;
    for (const draft of ["1.4", "+", "1e3", "10000", "-9007199254740992"]) {
      fireEvent.change(input, { target: { value: draft } });
      fireEvent.blur(input);
      expect(input.value).toBe("+3");
      expect(screen.getByRole("status").textContent).toMatch(/valor anterior/i);
    }
    expect(commit).not.toHaveBeenCalled();
  });

  it("clears a value intentionally and cancels an incomplete draft with Escape", () => {
    const commit = setup(2);
    const input = screen.getByRole("textbox") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "-" } });
    fireEvent.keyDown(input, { key: "Escape" });
    fireEvent.blur(input);
    expect(input.value).toBe("+2");
    expect(commit).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.blur(input);
    expect(commit.mock.calls).toEqual([[0]]);
  });

  it("leaves read-only views read-only while keeping the signed value visible", () => {
    setup(-2, false);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("-2")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });
});
