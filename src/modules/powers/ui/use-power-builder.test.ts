// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/powers";
import type { Power } from "../domain/types";
import { getEffectDescriptors } from "../domain/effect-descriptors";
import { usePowerBuilder } from "./use-power-builder";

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

describe("usePowerBuilder descriptor scopes", () => {
  it("saves the latest primary edit when an alternate is promoted and the editor is reopened", () => {
    const source: Power = {
      id: "elemental",
      name: "Elemental magic",
      rank: 5,
      descriptors: ["Magic"],
      primaryArrangementDescriptors: ["Legacy first member"],
      modifiers: [],
      effects: [EFFECTS.find(({ id }) => id === "dano")!],
      effectOptions: { dano: { rank: 5 } },
      effectDescriptors: { dano: ["Fire"] },
      alternatives: [{
        id: "ice",
        name: "Ice barrier",
        rank: 2,
        descriptors: ["Legacy second member"],
        modifiers: [],
        effects: [EFFECTS.find(({ id }) => id === "protecao")!],
        effectOptions: { protecao: { rank: 2 } },
        effectDescriptors: { protecao: ["Ice"] },
      }],
    };
    const editor = renderHook(() => usePowerBuilder(source));
    act(() => editor.result.current.updateEffectDescriptors("dano", ["Flame"]));
    // The edit must refresh the promotion callback without changing rank, effect, or modifiers.
    act(() => editor.result.current.swapAlternativeWithPrimary("ice"));
    const saved: Power = JSON.parse(JSON.stringify(editor.result.current.previewPower));
    editor.unmount();

    const reopened = renderHook(() => usePowerBuilder(saved));
    const power = reopened.result.current.previewPower;
    expect(power).toMatchObject({
      descriptors: ["Magic"],
      primaryArrangementDescriptors: ["Legacy second member"],
      effectDescriptors: { protecao: ["Ice"] },
      alternatives: [{
        id: "ice",
        descriptors: ["Legacy first member"],
        effectDescriptors: { dano: ["Flame"] },
      }],
    });
    expect(getEffectDescriptors(power, "protecao")).toEqual([
      "Magic", "Legacy second member", "Ice",
    ]);
  });
});

