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
    <ManualDefenseBonus
      title="Resistência"
      value={value}
      isEditMode={isEditMode}
      targetKey="synthetic"
      exceptional
      describedBy="manual-help"
      onCommit={onCommit}
    >
      {(control, details) => (
        <>
          {control}
          {details}
        </>
      )}
    </ManualDefenseBonus>,
  );
  return onCommit;
};

describe("manual defense bonus editor", () => {
  it("saves a signed adjustment once and shows a keyboard-accessible warning", () => {
    const commit = setup(0);
    const input = screen.getByRole("textbox", {
      name: "Bônus manual: Resistência",
    });
    fireEvent.change(input, { target: { value: "-2" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.blur(input);
    expect(commit.mock.calls).toEqual([[-2]]);
    expect(screen.getByText("Ajuste excepcional").tagName).toBe("SUMMARY");
    const explanation = screen.getByText(
      /Bônus excepcional de Resistência: não compra graduações/,
    );
    expect(explanation.closest("details")).toBeNull();
    expect(input.getAttribute("aria-describedby")?.split(" ")).toContain(
      explanation.id,
    );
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

  it("leaves read-only views read-only while keeping the exception visible", () => {
    setup(-2, false);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("-2")).toBeTruthy();
    expect(screen.getByText("Ajuste excepcional ativo")).toBeTruthy();
  });
});
