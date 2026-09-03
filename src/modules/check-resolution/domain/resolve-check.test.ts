import { describe, expect, it } from "vitest";

import { resolveCheck } from "./resolve-check";

describe("resolveCheck", () => {
  it("resolve a successful skill check with margin and degree", () => {
    expect(
      resolveCheck({
        kind: "pericia",
        d20: 12,
        modifiers: [
          { label: "Agilidade", value: 4 },
          { label: "Perícia", value: 6 },
        ],
        target: { label: "CD", value: 20, kind: "cd" },
      }),
    ).toMatchObject({
      modifierTotal: 10,
      total: 22,
      margin: 2,
      degree: 1,
      outcome: "success",
    });
  });

  it("returns a second degree for every five points above target", () => {
    expect(
      resolveCheck({
        kind: "ataque",
        d20: 15,
        modifiers: [{ label: "Ataque", value: 5 }],
        target: { label: "Defesa", value: 15, kind: "defesa" },
      }).degree,
    ).toBe(2);
  });

  it("returns negative degrees for failures", () => {
    expect(
      resolveCheck({
        kind: "salvamento",
        d20: 1,
        modifiers: [{ label: "Fortitude", value: 2 }],
        target: { label: "CD", value: 10, kind: "cd" },
      }),
    ).toMatchObject({ margin: -7, degree: -2, outcome: "failure" });
  });

  it("treats matching the target as a first-degree success", () => {
    expect(
      resolveCheck({
        kind: "defesa",
        d20: 10,
        modifiers: [],
        target: { label: "Defesa", value: 10, kind: "defesa" },
      }),
    ).toMatchObject({ margin: 0, degree: 1, outcome: "success" });
  });

  it("preserves modifier order and labels in the explanation", () => {
    const result = resolveCheck({
      kind: "pericia",
      d20: 12,
      modifiers: [
        { label: "Agilidade", value: 4 },
        { label: "Perícia", value: 6 },
      ],
      target: { label: "CD", value: 20, kind: "cd" },
    });

    expect(result.explanation).toBe(
      "d20 12 + Agilidade 4 + Perícia 6 = total 22; CD 20; margem +2; grau +1; sucesso",
    );
    expect(result.explanation.indexOf("Agilidade")).toBeLessThan(
      result.explanation.indexOf("Perícia"),
    );
  });

  it.each([
    ["d20 menor que 1", { d20: 0 }],
    ["d20 maior que 20", { d20: 21 }],
    ["d20 fracionário", { d20: 1.5 }],
    ["d20 infinito", { d20: Infinity }],
  ])("rejects %s", (_description, override) => {
    expect(() =>
      resolveCheck({
        kind: "pericia",
        d20: override.d20,
        modifiers: [],
        target: { label: "CD", value: 10, kind: "cd" },
      }),
    ).toThrow(/d20/i);
  });

  it("rejects a non-finite target", () => {
    expect(() =>
      resolveCheck({
        kind: "pericia",
        d20: 10,
        modifiers: [],
        target: { label: "CD", value: Number.NaN, kind: "cd" },
      }),
    ).toThrow(/target|alvo|CD/i);
  });

  it("rejects a non-finite modifier", () => {
    expect(() =>
      resolveCheck({
        kind: "pericia",
        d20: 10,
        modifiers: [{ label: "Perícia", value: Number.POSITIVE_INFINITY }],
        target: { label: "CD", value: 10, kind: "cd" },
      }),
    ).toThrow(/modifier|modificador|Perícia/i);
  });
});
