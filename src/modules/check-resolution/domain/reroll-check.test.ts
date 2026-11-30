import { describe, expect, it, vi } from "vitest";

import { rerollCheck } from "./reroll-check";
import { resolveCheck, resolveUltimateEffortCheck } from "./resolve-check";

const previous = resolveCheck({
  kind: "pericia",
  d20: 4,
  modifiers: [{ label: "Perícia", value: 5 }],
  target: { label: "CD", value: 15, kind: "cd" },
});

describe("rerollCheck", () => {
  it("rerolls once with the original context and preserves the previous result", () => {
    const roller = vi.fn(() => 18);

    const result = rerollCheck({ previous }, roller);

    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.request.previous).toBe(previous);
    expect(result.result.request).toEqual({
      ...previous.request,
      d20: 18,
    });
    expect(result.result.total).toBe(23);
    expect(result.result.outcome).toBe("success");
  });

  it("keeps natural attack handling in the shared check engine", () => {
    const attack = resolveCheck({
      kind: "ataque",
      d20: 5,
      modifiers: [{ label: "Ataque", value: 0 }],
      target: { label: "Defesa", value: 30, kind: "defesa" },
    });

    const result = rerollCheck({ previous: attack }, () => 20);

    expect(result.result.request.kind).toBe("ataque");
    expect(result.result.naturalResult).toBe("attack-threat");
    expect(result.result.outcome).toBe("success");
  });

  it("does not reroll an effective result that never rolled a die", () => {
    const replaced = resolveUltimateEffortCheck({
      kind: "pericia", modifiers: [], target: { label: "CD", value: 21, kind: "cd" },
    });
    const die = vi.fn(() => 20);
    expect(() => rerollCheck({ previous: replaced }, die)).toThrow(/não foi uma rolagem/);
    expect(die).not.toHaveBeenCalled();
  });

  it("rejects a missing previous result before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() => rerollCheck({ previous: null as never }, roller)).toThrow(
      "reroll previous result must be an object",
    );
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects a previous result without a request before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      rerollCheck({ previous: { total: 12 } as never }, roller),
    ).toThrow("reroll previous result fields must be own properties");
    expect(roller).not.toHaveBeenCalled();
  });

  it("does not mutate the previous resolution or its context", () => {
    const request = structuredClone(previous);

    rerollCheck({ previous: request }, () => 10);

    expect(request).toEqual(previous);
  });
});
