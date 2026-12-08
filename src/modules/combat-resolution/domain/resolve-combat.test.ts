import { describe, expect, it, vi } from "vitest";

import type {
  CheckModifier,
  CheckTarget,
  D20Roller,
} from "../../check-resolution";
import type { AidRequest, AttackRequest, SavingThrowRequest } from "./types";
import {
  resolveAid,
  resolveAttack,
  resolveSavingThrow,
} from "./resolve-combat";

const modifiers: readonly CheckModifier[] = [
  { label: "Ataque treinado", value: 2 },
  { label: "Cobertura", value: -1 },
];

const defense: CheckTarget & { kind: "defesa" } = {
  label: "Esquiva",
  value: 15,
  kind: "defesa",
};

const difficulty: CheckTarget & { kind: "cd" } = {
  label: "CD do poder",
  value: 15,
  kind: "cd",
};

const attackRequest: AttackRequest = {
  attackerId: "hero-1",
  targetId: "villain-1",
  effectId: "strike-1",
  modifiers,
  targetDefense: defense,
};

const savingThrowRequest: SavingThrowRequest = {
  attackerId: "villain-1",
  targetId: "hero-1",
  effectId: "stun-1",
  save: "fortitude",
  modifiers,
  difficulty,
};

const aidRequest: AidRequest = {
  supporterId: "hero-1",
  allyId: "ally-1",
  targetId: "villain-1",
  modifiers: [{ label: "Ataque", value: 2 }],
};

describe("combat resolution", () => {
  it.each([
    [15, "hit"],
    [5, "miss"],
  ] as const)(
    "resolves an attack as %s with one deterministic roll",
    (d20, outcome) => {
      const rollD20: D20Roller = vi.fn(() => d20);

      const result = resolveAttack(attackRequest, rollD20);

      expect(rollD20).toHaveBeenCalledTimes(1);
      expect(result).toMatchObject({
        request: attackRequest,
        check: {
          request: {
            kind: "ataque",
            modifiers,
            target: defense,
            d20,
          },
          modifierTotal: 1,
          total: d20 + 1,
          margin: d20 + 1 - defense.value,
          outcome: outcome === "hit" ? "success" : "failure",
        },
        outcome,
      });
    },
  );

  it("honors attack natural 20 and natural 1 at the combat boundary", () => {
    const automaticHit = resolveAttack(
      {
        ...attackRequest,
        targetDefense: { ...defense, value: 30 },
      },
      () => 20,
    );
    const automaticMiss = resolveAttack(
      {
        ...attackRequest,
        targetDefense: { ...defense, value: 1 },
      },
      () => 1,
    );

    expect(automaticHit.outcome).toBe("hit");
    expect(automaticHit.check.naturalResult).toBe("attack-threat");
    expect(automaticMiss.outcome).toBe("miss");
    expect(automaticMiss.check.naturalResult).toBe("attack-failure");
  });

  it.each([
    [16, "resisted"],
    [8, "failed"],
  ] as const)(
    "resolves a saving throw as %s with one deterministic roll",
    (d20, outcome) => {
      const rollD20: D20Roller = vi.fn(() => d20);

      const result = resolveSavingThrow(savingThrowRequest, rollD20);

      expect(rollD20).toHaveBeenCalledTimes(1);
      expect(result).toMatchObject({
        request: savingThrowRequest,
        check: {
          request: {
            kind: "salvamento",
            modifiers,
            target: difficulty,
            d20,
          },
          modifierTotal: 1,
          total: d20 + 1,
          margin: d20 + 1 - difficulty.value,
          outcome: outcome === "resisted" ? "success" : "failure",
        },
        outcome,
      });
    },
  );

  it("preserves combat metadata and the complete check resolution", () => {
    const result = resolveAttack(attackRequest, () => 15);

    expect(result.request).toBe(attackRequest);
    expect(result.request).toEqual({
      attackerId: "hero-1",
      targetId: "villain-1",
      effectId: "strike-1",
      modifiers,
      targetDefense: defense,
    });
    expect(result.check).toMatchObject({
      modifierTotal: 1,
      total: 16,
      margin: 1,
      degree: 1,
      outcome: "success",
    });
    expect(result.check.explanation).toContain("total 16");
  });

  it.each([
    ["attackerId", { ...attackRequest, attackerId: "   " }],
    ["targetId", { ...attackRequest, targetId: "" }],
    ["effectId", { ...attackRequest, effectId: "" }],
    [
      "defense label",
      { ...attackRequest, targetDefense: { ...defense, label: "" } },
    ],
  ] as const)(
    "rejects an empty attack %s before rolling",
    (_field, request) => {
      const rollD20 = vi.fn(() => 20);

      expect(() => resolveAttack(request, rollD20)).toThrow();
      expect(rollD20).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["attackerId", { ...savingThrowRequest, attackerId: "   " }],
    ["targetId", { ...savingThrowRequest, targetId: "" }],
    ["effectId", { ...savingThrowRequest, effectId: "" }],
    [
      "difficulty label",
      { ...savingThrowRequest, difficulty: { ...difficulty, label: "" } },
    ],
  ] as const)(
    "rejects an empty saving throw %s before rolling",
    (_field, request) => {
      const rollD20 = vi.fn(() => 20);

      expect(() => resolveSavingThrow(request, rollD20)).toThrow();
      expect(rollD20).not.toHaveBeenCalled();
    },
  );

  it("rejects swapped target kinds before rolling", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      resolveAttack(
        {
          ...attackRequest,
          targetDefense: {
            ...defense,
            kind: "cd",
          } as CheckTarget & { kind: "defesa" },
        },
        rollD20,
      ),
    ).toThrow("attack target must be a defense");
    expect(rollD20).not.toHaveBeenCalled();

    expect(() =>
      resolveSavingThrow(
        {
          ...savingThrowRequest,
          difficulty: {
            ...difficulty,
            kind: "defesa",
          } as CheckTarget & { kind: "cd" },
        },
        rollD20,
      ),
    ).toThrow("saving throw difficulty must be a cd");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects invalid saving throw kinds and modifiers before rolling", () => {
    const rollD20 = vi.fn(() => 20);

    expect(() =>
      resolveSavingThrow(
        { ...savingThrowRequest, save: "reflex" as "fortitude" },
        rollD20,
      ),
    ).toThrow("saving throw kind is invalid");
    expect(() =>
      resolveAttack(
        {
          ...attackRequest,
          modifiers: [{ label: "Inválido", value: Infinity }],
        },
        rollD20,
      ),
    ).toThrow("modifier value must be finite");
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects an invalid roller result through rollCheck", () => {
    const rollD20 = vi.fn(() => 0);

    expect(() => resolveAttack(attackRequest, rollD20)).toThrow(
      "d20 must be an integer from 1 to 20",
    );
    expect(rollD20).toHaveBeenCalledTimes(1);
  });

  it("does not mutate requests or nested modifier data", () => {
    const originalModifiers = [...modifiers];
    const originalDefense = { ...defense };
    const request: AttackRequest = {
      ...attackRequest,
      modifiers: originalModifiers,
      targetDefense: originalDefense,
    };
    const before = structuredClone(request);

    resolveAttack(request, () => 15);

    expect(request).toEqual(before);
    expect(request.modifiers).toBe(originalModifiers);
    expect(request.targetDefense).toBe(originalDefense);
  });

  it("rejects combat fields inherited from prototypes before rolling", () => {
    const rollD20 = vi.fn(() => 20);
    const inheritedModifier = Object.create({
      label: "Bônus herdado",
      value: 2,
    }) as CheckModifier;
    const inheritedDefense = Object.assign(
      Object.create({ label: "Defesa herdada", value: 15 }),
      { kind: "defesa" },
    ) as CheckTarget & { kind: "defesa" };

    expect(() =>
      resolveAttack(
        { ...attackRequest, modifiers: [inheritedModifier] },
        rollD20,
      ),
    ).toThrow("modifier fields must be own properties");

    expect(() =>
      resolveAttack(
        { ...attackRequest, targetDefense: inheritedDefense },
        rollD20,
      ),
    ).toThrow("target fields must be own properties");

    expect(rollD20).not.toHaveBeenCalled();
  });

  it("rejects a combat request whose required fields are inherited", () => {
    const rollD20 = vi.fn(() => 20);
    const inheritedRequest = Object.create(attackRequest) as AttackRequest;

    expect(() => resolveAttack(inheritedRequest, rollD20)).toThrow(
      "combat request fields must be own properties",
    );
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("resolves Aid against a fixed DC 10 and grants +2 only on success", () => {
    const success = resolveAid(aidRequest, () => 8);
    const failure = resolveAid(aidRequest, () => 7);

    expect(success).toMatchObject({
      request: aidRequest,
      check: {
        request: {
          kind: "ataque",
          modifiers: aidRequest.modifiers,
          target: { label: "CD de auxílio", value: 10, kind: "cd" },
          d20: 8,
        },
        outcome: "success",
      },
      outcome: "success",
      bonus: 2,
    });
    expect(failure).toMatchObject({
      check: { outcome: "failure" },
      outcome: "failure",
      bonus: 0,
    });
  });

  it.each([
    [1, -1, 0],
    [7, -1, 0],
    [8, 1, 2],
    [12, 1, 2],
    [13, 2, 2],
    [17, 2, 2],
    [18, 3, 5],
    [19, 3, 5],
    [20, 4, 5],
  ])("awards the handbook Aid bonus for d20=%i", (d20, degree, bonus) => {
    expect(resolveAid(aidRequest, () => d20)).toMatchObject({
      check: { degree },
      bonus,
    });
  });

  it("applies the Teamwork advantage once to the Aid supporter check", () => {
    const result = resolveAid(
      {
        ...aidRequest,
        advantages: [
          {
            id: "adv-teamwork",
            advantageId: "trabalho_em_equipe",
            ranks: 1,
          },
        ],
      },
      () => 3,
    );

    expect(result.check.request.modifiers).toEqual([
      { label: "Ataque", value: 2 },
      { label: "Trabalho em equipe", value: 5 },
    ]);
    expect(result.check.total).toBe(10);
    expect(result.bonus).toBe(2);
  });

  it.each([
    [undefined, "missing"],
    [
      [
        {
          id: "adv-teamwork",
          advantageId: "trabalho_em_equipe",
          ranks: 0,
        },
      ],
      "zero ranks",
    ],
  ] as const)("does not apply Teamwork for %s", (advantages, _label) => {
    const result = resolveAid(
      {
        ...aidRequest,
        ...(advantages === undefined ? {} : { advantages }),
      },
      () => 3,
    );

    expect(result.check.request.modifiers).toEqual(aidRequest.modifiers);
    expect(result.bonus).toBe(0);
  });
});
