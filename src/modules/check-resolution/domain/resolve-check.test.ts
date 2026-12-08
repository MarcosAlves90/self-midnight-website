import { describe, expect, it, vi } from "vitest";

import {
  resolveCheck,
  resolveUltimateEffortCheck,
  resolveComparativeCheck,
  resolveOpposedCheck,
  resolveRoutineOpposedCheck,
  resolveTeamworkCheck,
} from "./resolve-check";
import type {
  ComparativeCheckRequest,
  OpposedCheckRequest,
  RoutineOpposedCheckRequest,
  TeamworkCheckRequest,
} from "./types";

describe("Ultimate Effort effective 20", () => {
  it.each(["pericia", "salvamento", "defesa", "ataque"] as const)(
    "uses an effective not natural 20 for %s",
    (kind) => {
      const request = { kind, target: { kind: "cd" as const, label: "CD", value: 25 },
        modifiers: [{ label: "Ajuste", value: 2 }] };
      const effective = resolveUltimateEffortCheck(request);
      expect(effective).toMatchObject({
        request: { d20: 20, rollSource: "ultimate-effort" },
        total: 22, margin: -3, outcome: "failure", degree: -1, naturalResult: "none",
      });
      expect(effective.explanation).toContain("20 efetivo");
      expect(resolveCheck({ ...request, d20: 20 }).naturalResult).not.toBe("none");
    },
  );

  it("does not add a natural-20 degree to a successful check", () => {
    const result = resolveUltimateEffortCheck({
      kind: "pericia", modifiers: [], target: { kind: "cd", label: "CD", value: 20 },
    });
    expect(result).toMatchObject({ outcome: "success", degree: 1, naturalResult: "none" });
  });

  it("does not accept impossible face/source pairs", () => {
    expect(() => resolveCheck({
      kind: "pericia", modifiers: [], target: { kind: "cd", label: "CD", value: 1 },
      d20: 19, rollSource: "ultimate-effort",
    })).toThrow(/effective 20/);
  });
});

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

  it.each([
    [-21, -5], [-20, -4], [-19, -4],
    [-16, -4], [-15, -3], [-14, -3],
    [-11, -3], [-10, -2], [-9, -2],
    [-6, -2], [-5, -1], [-4, -1], [-1, -1],
    [0, 1], [4, 1], [5, 2], [6, 2],
  ])("matches the Handbook degree table at a margin of %i", (margin, degree) => {
    expect(resolveCheck({
      kind: "salvamento",
      d20: 10,
      modifiers: [{ label: "Fortitude", value: 10 + margin }],
      target: { label: "CD", value: 20, kind: "cd" },
    })).toMatchObject({ margin, degree, outcome: margin < 0 ? "failure" : "success" });
  });

  it("keeps a representable negative margin at one degree when division underflows", () => {
    expect(resolveCheck({
      kind: "salvamento",
      d20: 10,
      modifiers: [{ label: "Fortitude", value: -10 }],
      target: { label: "CD", value: Number.MIN_VALUE, kind: "cd" },
    })).toMatchObject({ margin: -Number.MIN_VALUE, degree: -1, outcome: "failure" });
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

  it("rejects precision overflow from cancellation with MAX_SAFE_INTEGER", () => {
    const MAX = Number.MAX_SAFE_INTEGER;
    // Intermediate overflow hidden by cancellation: MAX + 2 + (-MAX) = 2, but MAX + 2 overflows
    expect(() =>
      resolveCheck({
        kind: "pericia",
        d20: 10,
        modifiers: [
          { label: "A", value: MAX },
          { label: "B", value: 2 },
          { label: "C", value: -MAX },
        ],
        target: { label: "CD", value: 10, kind: "cd" },
      }),
    ).toThrow(/precis|segur|safe|overflow/i);
  });

  it("rejects precision overflow from d20+MAX_SAFE_INTEGER", () => {
    const MAX = Number.MAX_SAFE_INTEGER;
    // d20 + MAX_SAFE_INTEGER overflows safe integer range
    expect(() =>
      resolveCheck({
        kind: "pericia",
        d20: 10,
        modifiers: [{ label: "A", value: MAX }],
        target: { label: "CD", value: 10, kind: "cd" },
      }),
    ).toThrow(/precis|segur|safe|overflow/i);
  });

  it("turns a small failure into a success on a natural 20", () => {
    const result = resolveCheck({
      kind: "pericia",
      d20: 20,
      modifiers: [],
      target: { label: "CD", value: 25, kind: "cd" },
    });

    expect(result).toMatchObject({
      margin: -5,
      degree: 1,
      outcome: "success",
      naturalResult: "critical-success",
    });
    expect(result.explanation).toContain("natural 20: sucesso crítico");
  });

  it("raises a natural 20 by one degree without erasing a large failure", () => {
    const result = resolveCheck({
      kind: "salvamento",
      d20: 20,
      modifiers: [],
      target: { label: "CD", value: 40, kind: "cd" },
    });

    expect(result).toMatchObject({
      margin: -20,
      degree: -3,
      outcome: "failure",
      naturalResult: "critical-success",
    });
  });

  it("makes a natural 20 an automatic attack hit and records a threat", () => {
    const result = resolveCheck({
      kind: "ataque",
      d20: 20,
      modifiers: [],
      target: { label: "Defesa", value: 100, kind: "defesa" },
    });

    expect(result).toMatchObject({
      outcome: "success",
      degree: 1,
      naturalResult: "attack-threat",
    });
    expect(result.explanation).toContain("natural 20: ameaça de crítico");
  });

  it("makes a natural 1 an automatic attack failure", () => {
    const result = resolveCheck({
      kind: "ataque",
      d20: 1,
      modifiers: [{ label: "Ataque", value: 100 }],
      target: { label: "Defesa", value: 1, kind: "defesa" },
    });

    expect(result).toMatchObject({
      outcome: "failure",
      degree: -1,
      naturalResult: "attack-failure",
    });
    expect(result.explanation).toContain("natural 1: falha automática");
  });

  it("does not make a natural 1 an automatic failure outside attacks", () => {
    const result = resolveCheck({
      kind: "pericia",
      d20: 1,
      modifiers: [{ label: "Perícia", value: 9 }],
      target: { label: "CD", value: 10, kind: "cd" },
    });

    expect(result).toMatchObject({
      outcome: "success",
      degree: 1,
      naturalResult: "none",
    });
  });

  it("resolves both sides against the opposing total", () => {
    const request: OpposedCheckRequest = {
      first: {
        label: "Furtividade",
        kind: "pericia",
        modifiers: [{ label: "Furtividade", value: 5 }],
      },
      second: {
        label: "Percepção",
        kind: "pericia",
        modifiers: [{ label: "Percepção", value: 2 }],
      },
    };
    const roller = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(10);

    const result = resolveOpposedCheck(request, roller);

    expect(roller).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({
      request,
      winner: "first",
      first: {
        request: {
          d20: 10,
          target: { label: "Percepção", value: 12, kind: "cd" },
        },
        total: 15,
        margin: 3,
        outcome: "success",
      },
      second: {
        request: {
          d20: 10,
          target: { label: "Furtividade", value: 15, kind: "cd" },
        },
        total: 12,
        margin: -3,
        outcome: "failure",
      },
    });
  });

  it("uses the higher bonus when opposed totals tie", () => {
    const request: OpposedCheckRequest = {
      first: {
        label: "Enganação",
        kind: "pericia",
        modifiers: [{ label: "Enganação", value: 5 }],
      },
      second: {
        label: "Intuição",
        kind: "pericia",
        modifiers: [{ label: "Intuição", value: 3 }],
      },
    };

    const result = resolveOpposedCheck(
      request,
      vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
    );

    expect(result.first.total).toBe(15);
    expect(result.second.total).toBe(15);
    expect(result.winner).toBe("first");
    expect(result.tieBreak).toBeUndefined();
  });

  it("uses one 1-10 or 11-20 roll when total and bonuses tie", () => {
    const request: OpposedCheckRequest = {
      first: {
        label: "Veículos A",
        kind: "pericia",
        modifiers: [{ label: "Veículos", value: 4 }],
      },
      second: {
        label: "Veículos B",
        kind: "pericia",
        modifiers: [{ label: "Veículos", value: 4 }],
      },
    };
    const roller = vi
      .fn()
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(7);

    const result = resolveOpposedCheck(request, roller);

    expect(roller).toHaveBeenCalledTimes(3);
    expect(result).toMatchObject({
      winner: "first",
      tieBreak: { d20: 7, winner: "first" },
    });

    const secondRolls = [10, 10, 11];
    const secondWins = resolveOpposedCheck(
      request,
      () => secondRolls.shift() ?? 11,
    );

    expect(secondWins).toMatchObject({
      winner: "second",
      tieBreak: { d20: 11, winner: "second" },
    });
  });

  it("rejects malformed sides before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveOpposedCheck(
        {
          first: {
            label: "",
            kind: "pericia",
            modifiers: [],
          },
          second: {
            label: "Percepção",
            kind: "pericia",
            modifiers: [],
          },
        },
        roller,
      ),
    ).toThrow("opposed check side label must not be empty");
    expect(roller).not.toHaveBeenCalled();
  });

  it("does not mutate opposed requests", () => {
    const request: OpposedCheckRequest = {
      first: {
        label: "Atletismo",
        kind: "pericia",
        modifiers: [{ label: "Força", value: 2 }],
      },
      second: {
        label: "Atletismo rival",
        kind: "pericia",
        modifiers: [{ label: "Força", value: 1 }],
      },
    };
    const before = structuredClone(request);

    resolveOpposedCheck(request, () => 10);

    expect(request).toEqual(before);
  });
});

describe("resolveRoutineOpposedSide", () => {
  it("resolves the passive target as ten plus the modifier", async () => {
    type RoutineSideResolver = (request: {
      label: string;
      kind: "pericia";
      modifiers: readonly { label: string; value: number }[];
    }) => {
      label: string;
      modifierTotal: number;
      total: number;
      mode: "routine";
    };
    const resolverHelpers = (await import("./resolve-check")) as unknown as {
      resolveRoutineOpposedSide?: RoutineSideResolver;
    };
    const resolve = resolverHelpers.resolveRoutineOpposedSide;

    expect(typeof resolve).toBe("function");
    if (!resolve) throw new Error("routine-side resolver is missing");

    expect(
      resolve({
        label: "Percepção",
        kind: "pericia",
        modifiers: [{ label: "Percepção", value: 5 }],
      }),
    ).toEqual({
      label: "Percepção",
      modifierTotal: 5,
      total: 15,
      mode: "routine",
    });
    expect(
      resolve({
        label: "Percepção",
        kind: "pericia",
        modifiers: [{ label: "Percepção", value: -2 }],
      }).total,
    ).toBe(8);
    expect(() =>
      resolve({ label: " ", kind: "pericia", modifiers: [] }),
    ).toThrow();
  });
});

describe("resolveRoutineOpposedCheck", () => {
  const request: RoutineOpposedCheckRequest = {
    active: {
      label: "Furtividade",
      kind: "pericia",
      modifiers: [{ label: "Furtividade", value: 8 }],
    },
    routine: {
      label: "Percepção",
      kind: "pericia",
      modifiers: [{ label: "Percepção", value: 5 }],
    },
  };

  it("uses the passive modifier plus ten as the active target", () => {
    const roller = vi.fn(() => 10);

    const result = resolveRoutineOpposedCheck(request, roller);

    expect(roller).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      request,
      active: {
        request: {
          d20: 10,
          target: { label: "Percepção", value: 15, kind: "cd" },
        },
        total: 18,
        margin: 3,
        outcome: "success",
      },
      routine: {
        label: "Percepção",
        modifierTotal: 5,
        total: 15,
        mode: "routine",
      },
      winner: "active",
    });
  });

  it("lets the routine side win without resolving a second roll", () => {
    const roller = vi.fn(() => 4);

    const result = resolveRoutineOpposedCheck(request, roller);

    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.active.total).toBe(12);
    expect(result.active.outcome).toBe("failure");
    expect(result.winner).toBe("routine");
  });

  it("preserves active natural attack boundaries", () => {
    const attackRequest: RoutineOpposedCheckRequest = {
      ...request,
      active: { ...request.active, kind: "ataque" },
    };

    const result = resolveRoutineOpposedCheck(attackRequest, () => 1);

    expect(result.active.naturalResult).toBe("attack-failure");
    expect(result.active.outcome).toBe("failure");
    expect(result.winner).toBe("routine");
  });

  it("rejects malformed sides before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveRoutineOpposedCheck(
        {
          ...request,
          routine: { ...request.routine, modifiers: [{ label: "", value: 5 }] },
        },
        roller,
      ),
    ).toThrow("opposed check modifier label must not be empty");
    expect(roller).not.toHaveBeenCalled();
  });

  it("does not mutate routine opposed requests", () => {
    const before = structuredClone(request);

    resolveRoutineOpposedCheck(request, () => 10);

    expect(request).toEqual(before);
  });
});

describe("resolveComparativeCheck", () => {
  const request: ComparativeCheckRequest = {
    first: { label: "Força do herói", rank: 8 },
    second: { label: "Força do rival", rank: 6 },
  };

  it("lets the higher rank win without rolling", () => {
    const roller = vi.fn(() => 10);

    const result = resolveComparativeCheck(request, roller);

    expect(roller).not.toHaveBeenCalled();
    expect(result).toEqual({ request, winner: "first" });
  });

  it.each([
    [1, "first"],
    [10, "first"],
    [11, "second"],
    [20, "second"],
  ])("uses one d20 to break a tie (%i -> %s)", (d20, winner) => {
    const roller = vi.fn(() => d20);
    const result = resolveComparativeCheck(
      { ...request, second: { ...request.second, rank: 8 } },
      roller,
    );

    expect(roller).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ winner, tieBreak: { d20, winner } });
  });

  it("compares signed modifiers without rolling", () => {
    const roller = vi.fn(() => 10);
    const result = resolveComparativeCheck(
      {
        first: { label: "A", rank: -5 },
        second: { label: "B", rank: -2 },
      },
      roller,
    );

    expect(result.winner).toBe("second");
    expect(roller).not.toHaveBeenCalled();
  });

  it("rejects an invalid tie-break die", () => {
    expect(() =>
      resolveComparativeCheck(
        { ...request, second: { ...request.second, rank: 8 } },
        () => 21,
      ),
    ).toThrow();
  });

  it("rejects invalid sides before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveComparativeCheck(
        {
          first: { label: "", rank: 3 },
          second: { label: "Atletismo", rank: 2 },
        },
        roller,
      ),
    ).toThrow("comparative check side label must not be empty");
    expect(roller).not.toHaveBeenCalled();
  });

  it.each([2.5, Number.MAX_SAFE_INTEGER + 1])(
    "rejects invalid rank %s before rolling",
    (rank) => {
      const roller = vi.fn(() => 10);

      expect(() =>
        resolveComparativeCheck(
          {
            first: { label: "Atletismo", rank },
            second: { label: "Atletismo rival", rank: 2 },
          },
          roller,
        ),
      ).toThrow("comparative check rank must be a safe integer");
      expect(roller).not.toHaveBeenCalled();
    },
  );

  it("does not mutate comparative requests", () => {
    const before = structuredClone(request);

    resolveComparativeCheck(request, () => 10);

    expect(request).toEqual(before);
  });
});

describe("resolveTeamworkCheck", () => {
  const request: TeamworkCheckRequest = {
    leader: {
      kind: "pericia",
      modifiers: [{ label: "Líder", value: 6 }],
      target: { label: "CD da tarefa", value: 15, kind: "cd" },
    },
    helpers: [
      { label: "Ajudante 1", kind: "pericia", modifiers: [] },
      {
        label: "Ajudante 2",
        kind: "pericia",
        modifiers: [{ label: "Bônus", value: 10 }],
      },
      {
        label: "Ajudante 3",
        kind: "pericia",
        modifiers: [{ label: "Penalidade", value: -2 }],
      },
    ],
  };

  it("resolves the leader and each helper against the correct target", () => {
    const roller = vi.fn().mockReturnValue(10);

    const result = resolveTeamworkCheck(request, roller);

    expect(roller).toHaveBeenCalledTimes(4);
    expect(result.leader).toMatchObject({
      request: { d20: 10, target: request.leader.target },
      total: 16,
      outcome: "success",
    });
    expect(
      result.helpers.map(({ check, bonus }) => [check.total, bonus]),
    ).toEqual([
      [10, 2],
      [20, 5],
      [8, 0],
    ]);
    expect(
      result.helpers.every(({ check }) => check.request.target.value === 10),
    ).toBe(true);
    expect(result.totalHelperBonus).toBe(5);
  });

  it("maps individual helper degrees to the source bonus bands", () => {
    const result = resolveTeamworkCheck(
      {
        leader: request.leader,
        helpers: [
          {
            label: "A",
            kind: "pericia",
            modifiers: [{ label: "Bônus", value: 10 }],
          },
          {
            label: "B",
            kind: "pericia",
            modifiers: [{ label: "Bônus", value: 20 }],
          },
        ],
      },
      () => 10,
    );

    expect(result.helpers.map(({ bonus }) => bonus)).toEqual([5, 5]);
    expect(result.totalHelperBonus).toBe(5);
  });

  it("allows a leader without helpers", () => {
    const roller = vi.fn(() => 12);

    const result = resolveTeamworkCheck(
      { leader: request.leader, helpers: [] },
      roller,
    );

    expect(roller).toHaveBeenCalledTimes(1);
    expect(result.helpers).toEqual([]);
    expect(result.totalHelperBonus).toBe(0);
  });

  it("applies helper bonuses without rolling the leader again", () => {
    const roller = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(10);
    const result = resolveTeamworkCheck(
      {
        leader: request.leader,
        helpers: [{ label: "A", kind: "pericia", modifiers: [] }],
      },
      roller,
    );

    expect(roller).toHaveBeenCalledTimes(2);
    expect(result.leader.total).toBe(16);
    expect(result.effectiveLeader).toMatchObject({
      total: 18,
      margin: 3,
      request: {
        d20: 10,
        modifiers: [
          ...request.leader.modifiers,
          { label: "Auxílio de equipe", value: 2 },
        ],
      },
    });
    expect(result.effectiveLeader.outcome).toBe("success");
  });

  it("applies the penalty for two or more aggregate failure degrees", () => {
    const result = resolveTeamworkCheck(
      {
        leader: request.leader,
        helpers: [
          {
            label: "A",
            kind: "pericia",
            modifiers: [{ label: "Penalidade", value: -6 }],
          },
        ],
      },
      () => 10,
    );

    expect(result.helpers[0].bonus).toBe(-2);
    expect(result.totalHelperBonus).toBe(-2);
    expect(result.effectiveLeader).not.toBe(result.leader);
    expect(result.effectiveLeader.total).toBe(14);
  });

  it("uses the aggregate band instead of summing individual success bonuses", () => {
    const result = resolveTeamworkCheck(
      {
        leader: request.leader,
        helpers: [
          { label: "A", kind: "pericia", modifiers: [] },
          { label: "B", kind: "pericia", modifiers: [] },
        ],
      },
      () => 10,
    );

    expect(result.helpers.map(({ bonus }) => bonus)).toEqual([2, 2]);
    expect(result.totalHelperBonus).toBe(2);
    expect(result.effectiveLeader.total).toBe(18);
  });

  it("cancels one success degree with one failure degree", () => {
    const result = resolveTeamworkCheck(
      {
        leader: request.leader,
        helpers: [
          { label: "A", kind: "pericia", modifiers: [] },
          {
            label: "B",
            kind: "pericia",
            modifiers: [{ label: "Penalidade", value: -2 }],
          },
        ],
      },
      () => 10,
    );

    expect(
      result.helpers.map(({ check, bonus }) => [check.degree, bonus]),
    ).toEqual([
      [1, 2],
      [-1, 0],
    ]);
    expect(result.totalHelperBonus).toBe(0);
    expect(result.effectiveLeader).toBe(result.leader);
  });

  it("rejects malformed helpers before rolling", () => {
    const roller = vi.fn(() => 10);

    expect(() =>
      resolveTeamworkCheck(
        {
          leader: request.leader,
          helpers: [{ label: "", kind: "pericia", modifiers: [] }],
        },
        roller,
      ),
    ).toThrow("teamwork helper label must not be empty");
    expect(roller).not.toHaveBeenCalled();
  });

  it("does not mutate teamwork requests", () => {
    const before = structuredClone(request);

    resolveTeamworkCheck(request, () => 10);

    expect(request).toEqual(before);
  });
});
