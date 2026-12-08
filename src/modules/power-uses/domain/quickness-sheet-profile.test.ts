import { describe, expect, it } from "vitest";
import type { Power } from "@/modules/powers";
import { listSheetQuicknessOptions } from "./quickness-sheet-profile";

const power: Power = {
  id: "quickness", name: "Quickness", rank: 7, descriptors: [], modifiers: [],
  effects: [{ id: "rapidez", name: "Rapidez", baseCost: 1, description: "",
    category: "movimento", action: "livre", range: "pessoal", duration: "sustentado" }],
};

describe("sheet Quickness profiles", () => {
  it("does not infer the power from its name, and uses the purchased effect rank", () => {
    expect(listSheetQuicknessOptions([{ ...power, effects: [] }])).toEqual([]);
    expect(listSheetQuicknessOptions([{ ...power, effectOptions: { rapidez: { rank: 3 } } }]))
      .toEqual([{ powerId: "quickness", label: "Quickness", effectiveRank: 3, scope: { kind: "any" } }]);
    expect(listSheetQuicknessOptions([{ ...power, rank: -1 }])).toEqual([]);
  });

  it("skips malformed saved sheets and modifiers without hiding valid siblings", () => {
    const stored = [
      null, { ...power, effects: null }, { ...power, effects: [null] },
      { ...power, modifiers: null }, { ...power, modifiers: [{ modifierId: "limitado" }] },
      { ...power, id: "valid" },
    ] as unknown as Power[];
    expect(listSheetQuicknessOptions(stored).map(({ powerId }) => powerId)).toEqual(["valid"]);
  });

  it("does not offer a saved rank that overflows at a negative published baseline", () => {
    const max = Number.MAX_SAFE_INTEGER;
    const oversized = { ...power, effectOptions: { rapidez: { rank: max } } };
    expect(listSheetQuicknessOptions([oversized, { ...power, id: "valid" }]).map(({ powerId }) => powerId))
      .toEqual(["valid"]);
    const validEdge = { ...power, effectOptions: { rapidez: { rank: max - 5 } } };
    expect(listSheetQuicknessOptions([validEdge])[0].effectiveRank).toBe(max - 5);
  });

  it("requires a configured case for the existing Limited flaw", () => {
    const limited: Power = { ...power, modifiers: [{ id: "limited", modifierId: "limitado",
      modifier: { id: "limitado", name: "Limited", description: "", type: "falha", costPerRank: -1 } }] };
    expect(listSheetQuicknessOptions([limited])[0].scope).toBeNull();
    expect(listSheetQuicknessOptions([{ ...limited, effectOptions: { rapidez: { quicknessScope: "mental" } } }])[0].scope)
      .toEqual({ kind: "type", type: "mental" });
    expect(listSheetQuicknessOptions([{ ...limited, effectOptions: { rapidez: { quicknessScope: "task" } } }])[0].scope)
      .toBeNull();
    expect(listSheetQuicknessOptions([{ ...limited, effectOptions: { rapidez: {
      quicknessScope: "task", quicknessTask: "  Ler  histórias   ",
    } } }])[0].scope).toEqual({ kind: "task", taskId: "ler histórias" });
  });
});
