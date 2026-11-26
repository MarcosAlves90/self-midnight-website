import { describe, expect, it, vi } from "vitest";
import { createSessionState } from "@/modules/session-state";
import { createEncounterState } from "@/modules/encounter-state";
import type { CharacterDocument } from "@/lib/types/character";
import type { Power } from "@/modules/powers/domain/types";
import { calculatePowerTotalCostDomain } from "@/modules/powers/domain/power-cost";
import {
  allocateDynamicArray,
  listDynamicArrays,
  parseDynamicAllocation,
  projectDynamicPowers,
} from "./dynamic-alternate-effects";

const dynamic = {
  id: "dynamic",
  modifierId: "efeito-alternativo-dinamico",
  modifier: {
    id: "efeito-alternativo-dinamico",
    name: "Dinâmico",
    type: "extra" as const,
    costPerRank: 2,
    isFlat: true,
    description: "",
  },
};

function power(
  id: string,
  rank: number,
  baseCost: number,
  dynamicMember = true,
): Power {
  return {
    id,
    rank,
    name: id,
    descriptors: [],
    modifiers: dynamicMember ? [dynamic] : [],
    effects: [
      {
        id: "dano",
        name: "Dano",
        baseCost,
        description: "",
        category: "ataque",
        action: "padrao",
        range: "perto",
        duration: "instantaneo",
      },
    ],
  };
}

const base: Power = {
  ...power("base", 10, 1),
  alternatives: [power("alt", 5, 2), power("static", 10, 1, false)],
};
const character = { powers: [base] } as CharacterDocument;
const entry = (powerId: string, rank: number) => ({
  powerId,
  effectId: "dano",
  rank,
});
const input = (...entries: ReturnType<typeof entry>[]) => ({
  arrayId: "base",
  encounterVersion: 1,
  entries,
});
const session = createSessionState();
const initial = {
  ...createEncounterState("demo"),
  started: true,
  round: 1,
  activeParticipantId: "hero",
  participants: { hero: { id: "hero", initiative: 1, label: "Hero" } },
};

describe("Dynamic Alternate Effects", () => {
  it("prices 1 PP for a dynamic base and 2 total for a dynamic alternative, outside the shared pool", () => {
    expect(calculatePowerTotalCostDomain(base)).toBe(14);
    expect(
      listDynamicArrays(initial, session, "hero", [base])[0],
    ).toMatchObject({
      pool: 10,
      spent: 10,
      entries: [entry("base", 10)],
      canChange: true,
      members: [
        { powerId: "base", maxRank: 10 },
        { powerId: "alt", maxRank: 5 },
      ],
    });
  });

  it("allocates two members at reduced effectiveness and preserves budgets", () => {
    const allocated = allocateDynamicArray(
      initial,
      session,
      "hero",
      [base],
      input(entry("base", 4), entry("alt", 3)),
    );
    expect(allocated.actionsByParticipant).toBe(initial.actionsByParticipant);
    expect(allocated.dynamicArrayHistory).toMatchObject([
      { round: 1, points: 10 },
    ]);
    const projected = projectDynamicPowers(allocated, "hero", character);
    expect(
      projected.powers.map((p) => [p.id, p.effectOptions?.dano.rank]),
    ).toEqual([
      ["base", 4],
      ["alt", 3],
    ]);
    expect(character.powers[0].rank).toBe(10);
    expect(projectDynamicPowers(allocated, "someone else", character)).toBe(
      character,
    );
  });

  it("preserves history through serialization, persists the selection and redistributes on the next turn", () => {
    const first = allocateDynamicArray(
      initial,
      session,
      "hero",
      [base],
      input(entry("alt", 5)),
    );
    const reload = JSON.parse(JSON.stringify(first)) as typeof first;
    expect(listDynamicArrays(reload, session, "hero", [base])[0]).toMatchObject(
      {
        entries: [entry("alt", 5)],
        canChange: false,
      },
    );
    expect(
      projectDynamicPowers(reload, "hero", character).powers.map((p) => p.id),
    ).toEqual(["alt"]);
    expect(() =>
      allocateDynamicArray(
        reload,
        session,
        "hero",
        [base],
        input(entry("base", 10)),
      ),
    ).toThrow(/uma vez/);
    const next = allocateDynamicArray(
      { ...reload, round: 2 },
      session,
      "hero",
      [base],
      input(entry("base", 7)),
    );
    expect(
      next.dynamicArrayHistory?.map((record) => [record.round, record.points]),
    ).toEqual([
      [1, 10],
      [2, 7],
    ]);
    expect(listDynamicArrays(next, session, "hero", [base])[0].entries).toEqual(
      [entry("base", 7)],
    );
  });

  it.each([
    [[entry("base", 5), entry("alt", 3)], /pool/],
    [[entry("alt", 6)], /graduação comprada/],
    [[entry("static", 1)], /não pertence/],
    [[entry("alt", 1), entry("alt", 2)], /só pode/],
  ] as const)(
    "rejects unsafe allocation %j without RNG or in-memory changes",
    (entries, error) => {
      const random = vi.spyOn(Math, "random");
      try {
        const before = structuredClone(initial);
        expect(() =>
          allocateDynamicArray(
            initial,
            session,
            "hero",
            [base],
            input(...entries),
          ),
        ).toThrow(error);
        expect(initial).toEqual(before);
        expect(random).not.toHaveBeenCalled();
      } finally {
        random.mockRestore();
      }
    },
  );

  it("removes an invalid old allocation after a purchased sheet edit", () => {
    const stored = allocateDynamicArray(
      initial,
      session,
      "hero",
      [base],
      input(entry("alt", 3)),
    );
    const edited = {
      ...character,
      powers: [{ ...base, alternatives: [] }],
    };
    expect(projectDynamicPowers(stored, "hero", edited).powers).toEqual([]);
  });

  it("does not accept a client-provided point cost or actor", () => {
    expect(() =>
      parseDynamicAllocation({ ...input(entry("alt", 3)), actorId: "other" }),
    ).toThrow();
    expect(() =>
      parseDynamicAllocation({
        ...input(),
        entries: [{ ...entry("alt", 3), points: 1 }],
      }),
    ).toThrow();
  });
});
