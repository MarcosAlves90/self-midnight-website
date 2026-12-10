// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EffectiveValue } from "./effective-value";

vi.hoisted(() => {
  // The test setup installs Web Locks by copying navigator's enumerable values.
  if (typeof navigator.userAgent !== "string") {
    Object.defineProperty(navigator, "userAgent", { value: "Vitest jsdom" });
  }
});

afterEach(cleanup);

describe("effective value details", () => {
  it("leaves ordinary and zero-only values as plain text", () => {
    const { rerender } = render(<EffectiveValue label="Vigor" value={5} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("5")).toBeDefined();
    rerender(
      <EffectiveValue
        label="Vigor"
        value={5}
        breakdown={{
          baseline: 5,
          sources: [{ id: "zero", label: "Sem efeito ativo", delta: 0 }],
        }}
      />,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("Sem efeito ativo")).toBeNull();
  });

  it("opens exact signed zero-net details without invoking surrounding actions", async () => {
    const roll = vi.fn();
    const user = userEvent.setup();
    render(
      <>
        <button onClick={roll}>Rolar perícia</button>
        <EffectiveValue
          label="Percepção"
          value={5}
          breakdown={{
            baseline: 5,
            sources: [
              { id: "up", label: "Via Prontidão · Alteração", delta: 2 },
              { id: "down", label: "Via Prontidão · Alteração", delta: -2 },
              { id: "none", label: "Inativo", delta: 0 },
            ],
          }}
        />
      </>,
    );
    const trigger = screen.getByRole("button", {
      name: /Percepção.*5.*modificadores/i,
    });
    trigger.focus();
    await user.keyboard("{Enter}");
    const dialog = within(
      screen.getByRole("dialog", { name: "Modificadores de Percepção" }),
    );
    expect(dialog.getByText("Via Prontidão · Alteração (1)")).toBeDefined();
    expect(dialog.getByText("Via Prontidão · Alteração (2)")).toBeDefined();
    expect(dialog.getByText("+2")).toBeDefined();
    expect(dialog.getByText("-2")).toBeDefined();
    expect(dialog.queryByText("Inativo")).toBeNull();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(roll).not.toHaveBeenCalled();
  });

  it("removes old source names if the active view loses those contributions", () => {
    const { rerender } = render(
      <EffectiveValue
        label="Resistência"
        value={8}
        breakdown={{
          baseline: 5,
          sources: [{ id: "p", label: "Sol · Proteção", delta: 3 }],
        }}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Resistência.*modificadores/i }),
    );
    expect(screen.getByText("Sol · Proteção")).toBeDefined();
    rerender(<EffectiveValue label="Resistência" value={5} />);
    expect(screen.queryByText("Sol · Proteção")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
