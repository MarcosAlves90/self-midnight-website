import { describe, expect, it, vi } from "vitest";

import { rollCheck } from "./roll-check";
import {
  resolveComparativeCheck,
  resolveOpposedCheck,
  resolveRoutineOpposedCheck,
  resolveTeamworkCheck,
} from "..";
import type {
  ComparativeCheckRequest,
  OpposedCheckRequest,
  RoutineOpposedCheckRequest,
  TeamworkCheckRequest,
} from "..";

const request = {
  kind: "pericia" as const,
  modifiers: [
    { label: "Agilidade", value: 4 },
    { label: "Perícia", value: 6 },
  ],
  target: { label: "CD", value: 20, kind: "cd" as const },
};

describe("rollCheck", () => {
  it("rolls once and resolves the check with the injected d20", () => {
    const rollD20 = vi.fn(() => 18);

    const result = rollCheck(request, rollD20);

    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(result.request).toMatchObject({ ...request, d20: 18 });
    expect(result).toMatchObject({
      modifierTotal: 10,
      total: 28,
      margin: 8,
      degree: 2,
      outcome: "success",
      naturalResult: "none",
    });
  });

  it.each([0, 21])("rejects an injected d20 value of %i", (d20) => {
    expect(() => rollCheck(request, () => d20)).toThrow(/d20/i);
  });

  it("exposes opposed checks from the public module boundary", () => {
    const opposed: OpposedCheckRequest = {
      first: { label: "Furtividade", kind: "pericia", modifiers: [] },
      second: { label: "Percepção", kind: "pericia", modifiers: [] },
    };

    expect(resolveOpposedCheck(opposed, () => 10).winner).toBe("first");
  });

  it("exposes routine opposed checks from the public module boundary", () => {
    const routine: RoutineOpposedCheckRequest = {
      active: {
        label: "Furtividade",
        kind: "pericia",
        modifiers: [{ label: "Furtividade", value: 5 }],
      },
      routine: {
        label: "Percepção",
        kind: "pericia",
        modifiers: [{ label: "Percepção", value: 4 }],
      },
    };

    expect(resolveRoutineOpposedCheck(routine, () => 10).routine.total).toBe(
      14,
    );
  });

  it("exposes comparative checks from the public module boundary", () => {
    const comparative: ComparativeCheckRequest = {
      first: { label: "Força A", rank: 5 },
      second: { label: "Força B", rank: 4 },
    };

    expect(resolveComparativeCheck(comparative).winner).toBe("first");
  });

  it("exposes teamwork checks from the public module boundary", () => {
    const teamwork: TeamworkCheckRequest = {
      leader: request,
      helpers: [],
    };

    expect(resolveTeamworkCheck(teamwork, () => 10)).toMatchObject({
      totalHelperBonus: 0,
      effectiveLeader: { total: 20 },
    });
  });
});
