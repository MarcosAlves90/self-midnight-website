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
  it("does not reduce the usable pool of a Removable dynamic device", () => {
    const removable = {
      ...dynamic,
      id: "removable",
      modifierId: "removivel",
      modifier: { ...dynamic.modifier, id: "removivel", type: "falha" as const, costPerRank: -1 },
      options: { removableMode: "easy" },
    };
    const device = { ...base, modifiers: [...base.modifiers, removable] };
    expect(calculatePowerTotalCostDomain(device)).toBe(8);
    expect(listDynamicArrays(initial, session, "hero", [device])[0]).toMatchObject({ pool: 10, spent: 10 });
    const result = allocateDynamicArray(initial, session, "hero", [device], input(entry("base", 4), entry("alt", 3)));
    expect(result.dynamicArrayHistory).toMatchObject([{ points: 10 }]);
    expect(projectDynamicPowers(initial, "hero", { powers: [device], assets: [] }).powers[0]).toMatchObject({ id: "base", modifiers: [] });
    expect(projectDynamicPowers(result, "hero", { powers: [device], assets: [] }).powers.map(({ id }) => id)).toEqual(["base", "alt"]);

    const mixed = {
      ...device,
      modifiers: [removable],
      alternatives: [power("alt", 5, 2), power("second-alt", 10, 1)],
    };
    expect(listDynamicArrays(initial, session, "hero", [mixed])[0]).toMatchObject({
      pool: 10, activeStaticMemberId: "base", entries: [],
    });
    expect(projectDynamicPowers(initial, "hero", { powers: [mixed], assets: [] }).powers[0]).toMatchObject({ id: "base", modifiers: [] });
  });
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
    const unrelated = projectDynamicPowers(allocated, "someone else", character).powers;
    expect(unrelated.map(({ id, rank }) => [id, rank])).toEqual([["base", 10]]);
    expect(unrelated[0]).not.toHaveProperty("alternatives");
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

it("switches between one exclusive mode and a shared allocation using one turn window", async () => {
  const { applyEncounterArrayInput } = await import("./encounter-array-selection");
  const choose = { mode: "static" as const, arrayId: "base", memberId: "static", encounterVersion: 1 };
  const active = applyEncounterArrayInput(initial, session, "hero", character, choose);
  expect(active.dynamicArrayHistory?.at(-1)).toMatchObject({ staticMemberId: "static", points: 10, entries: [] });
  const reloaded = JSON.parse(JSON.stringify(active)) as typeof active;
  expect(projectDynamicPowers(reloaded, "hero", character).powers.map(({ id }) => id)).toEqual(["static"]);
  expect(listDynamicArrays(reloaded, session, "hero", [base])[0]).toMatchObject({
    activeStaticMemberId: "static", staticMembers: [{ id: "static" }], canChange: false,
  });
  expect(applyEncounterArrayInput(reloaded, session, "hero", character, choose)).toBe(reloaded);
  const allocate = input(entry("base", 4), entry("alt", 3));
  expect(() => applyEncounterArrayInput(reloaded, session, "hero", character, allocate)).toThrow(/uma vez/);
  const shared = applyEncounterArrayInput({ ...reloaded, round: 2 }, session, "hero", character, allocate);
  expect(projectDynamicPowers(shared, "hero", character).powers.map(({ id }) => id)).toEqual(["base", "alt"]);
  expect(() => applyEncounterArrayInput(shared, session, "hero", character, choose)).toThrow(/uma vez/);
  const switched = applyEncounterArrayInput({ ...shared, round: 3 }, session, "hero", character, choose);
  expect(projectDynamicPowers(switched, "hero", character).powers.map(({ id }) => id)).toEqual(["static"]);
  const corrupt = { ...switched, dynamicArrayHistory: [
    { ...switched.dynamicArrayHistory!.at(-1)!, entries: [entry("alt", 1)] },
  ] };
  expect(projectDynamicPowers(corrupt, "hero", character).powers).toEqual([]);
  const tooExpensive = { ...character, powers: [{ ...base, alternatives: [base.alternatives![0], power("static", 11, 1, false)] }] };
  expect(() => applyEncounterArrayInput(initial, session, "hero", tooExpensive, choose)).toThrow(/verificável/);
});
