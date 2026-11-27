/* @vitest-environment jsdom */
import React from "react";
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
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { executeExtraEffortAfflictionResistance } from "@/modules/encounter-session-state/application/execute-extra-effort-affliction-resistance";
import {
  resistanceCommand,
  resistanceFixture,
  resistanceCharacter,
} from "@/modules/encounter-session-state/application/extra-effort-resistance.fixture";
import { EncounterExtraEffortResistance } from "./encounter-extra-effort-resistance";

afterEach(cleanup);
describe("Extra Effort resistance panel", () => {
  it("only offers the active owner's resistance and requires an explicit fatigue confirmation", async () => {
    const encounter = resistanceFixture();
    const output = executeExtraEffortAfflictionResistance(
      encounter.state,
      encounter.session!,
      resistanceCommand,
      resistanceCharacter(),
      () => 20,
    );
    const submit = vi.fn(async () => ({
      ...encounter,
      state: output.encounter,
      session: output.session,
      version: 4,
    }));
    const { rerender } = render(
      <EncounterExtraEffortResistance
        encounter={encounter}
        currentUserId="admin"
        onApplyEvent={submit}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Resistir com Esforço Extra" }),
    ).toBeNull();
    rerender(
      <EncounterExtraEffortResistance
        encounter={encounter}
        currentUserId="owner-1"
        onApplyEvent={submit}
      />,
    );
    const button = screen.getByRole<HTMLButtonElement>("button", {
      name: "Resistir com Esforço Extra",
    });
    expect(button.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(button.disabled).toBe(false);
    rerender(
      <EncounterExtraEffortResistance
        encounter={{ ...encounter, version: 4 }}
        currentUserId="owner-1"
        onApplyEvent={submit}
      />,
    );
    expect(button.disabled).toBe(true);
    rerender(
      <EncounterExtraEffortResistance
        encounter={encounter}
        currentUserId="owner-1"
        onApplyEvent={submit}
      />,
    );
    expect(button.disabled).toBe(false);

    fireEvent.click(button);
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe(
        "Você resistiu à Aflição.",
      ),
    );
    expect(submit).toHaveBeenCalledWith(resistanceCommand);
  });
});
