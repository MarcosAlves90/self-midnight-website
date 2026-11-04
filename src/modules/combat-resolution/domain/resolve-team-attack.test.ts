import { describe, expect, it, vi } from "vitest";

import type { AdvantageInstance } from "../../advantages";
import type {
  AttackRequest,
  TeamAttackMemberRequest,
  TeamAttackRequest,
} from "./types";
import { resolveTeamAttack } from "./resolve-team-attack";

const defense = { label: "Esquiva", value: 15, kind: "defesa" } as const;

const teamwork: AdvantageInstance = {
  id: "adv-teamwork",
  advantageId: "trabalho_em_equipe",
  ranks: 1,
};

function createAttack(attackerId: string): AttackRequest {
  return {
    attackerId,
    targetId: "villain-1",
    effectId: "damage",
    modifiers: [],
    targetDefense: defense,
  };
}

function createMember(
  attackerId: string,
  overrides: Partial<TeamAttackMemberRequest> = {},
): TeamAttackMemberRequest {
  return {
    attack: createAttack(attackerId),
    effectRank: 5,
    resistanceId: "toughness",
    role: "support",
    ...overrides,
  };
}

function createRequest(
  members: readonly TeamAttackMemberRequest[],
): TeamAttackRequest {
  return {
    targetId: "villain-1",
    members,
  };
}

describe("resolveTeamAttack", () => {
  it("resolves each attack, keeps the largest hit rank, and grants +2 for one supporting degree", () => {
    const rollD20 = vi
      .fn<() => number>()
      .mockReturnValueOnce(15)
      .mockReturnValueOnce(10);
    const request = createRequest([
      createMember("hero-1", { role: "main", effectRank: 5 }),
      createMember("hero-2", { effectRank: 4, advantages: [teamwork] }),
    ]);

    const result = resolveTeamAttack(request, rollD20);

    expect(rollD20).toHaveBeenCalledTimes(2);
    expect(result.outcome).toBe("hit");
    expect(result.effectRank).toBe(5);
    expect(result.bonus).toBe(2);
    expect(result.supportingDegrees).toBe(1);
    expect(result.members.map((member) => member.outcome)).toEqual([
      "hit",
      "hit",
    ]);
    expect(result.members[1].attack?.check.request.modifiers).toEqual([
      { label: "Trabalho em equipe", value: 5 },
    ]);
  });

  it("grants +5 when the other successful attacks total at least three degrees", () => {
    const request = createRequest([
      createMember("hero-1", { role: "main", effectRank: 6 }),
      createMember("hero-2", { effectRank: 4 }),
      createMember("hero-3", { effectRank: 4 }),
    ]);

    const result = resolveTeamAttack(
      request,
      vi
        .fn()
        .mockReturnValueOnce(15)
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(15),
    );

    expect(result.bonus).toBe(5);
    expect(result.supportingDegrees).toBeGreaterThanOrEqual(3);
  });

  it("ignores failed attacks instead of subtracting their failure degrees", () => {
    const request = createRequest([
      createMember("hero-1", { role: "main", effectRank: 5 }),
      createMember("hero-2", { effectRank: 5 }),
    ]);

    const result = resolveTeamAttack(
      request,
      vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(1),
    );

    expect(result.outcome).toBe("hit");
    expect(result.bonus).toBe(0);
    expect(result.supportingDegrees).toBe(0);
    expect(result.members[1].outcome).toBe("miss");
    expect(result.members[1].degrees).toBe(0);
  });

  it("allows an effect without an attack check and counts it as one supporting degree without rolling", () => {
    const rollD20 = vi.fn().mockReturnValue(15);
    const request = createRequest([
      createMember("hero-1", { role: "main", effectRank: 5 }),
      createMember("hero-2", { requiresAttackCheck: false, effectRank: 4 }),
    ]);

    const result = resolveTeamAttack(request, rollD20);

    expect(rollD20).toHaveBeenCalledTimes(1);
    expect(result.members[1]).toMatchObject({
      attack: null,
      outcome: "automatic-hit",
      degrees: 1,
    });
    expect(result.bonus).toBe(2);
  });

  it("does not apply Teamwork to the main attack", () => {
    const request = createRequest([
      createMember("hero-1", {
        role: "main",
        advantages: [teamwork],
      }),
      createMember("hero-2"),
    ]);

    const result = resolveTeamAttack(request, vi.fn().mockReturnValue(15));

    expect(result.members[0].attack?.check.request.modifiers).toEqual([]);
  });

  it.each([
    [
      "effect identity",
      { attack: { ...createAttack("hero-2"), effectId: "affliction" } },
    ],
    ["resistance identity", { resistanceId: "fortitude" }],
    ["rank distance", { effectRank: 11 }],
  ] as const)("rejects incompatible %s before rolling", (_label, override) => {
    const rollD20 = vi.fn().mockReturnValue(15);
    const request = createRequest([
      createMember("hero-1", { role: "main" }),
      createMember("hero-2", override),
    ]);

    expect(() => resolveTeamAttack(request, rollD20)).toThrow();
    expect(rollD20).not.toHaveBeenCalled();
  });

  it("requires at least two members and exactly one main member", () => {
    expect(() =>
      resolveTeamAttack(
        createRequest([createMember("hero-1", { role: "main" })]),
        () => 15,
      ),
    ).toThrow("at least two");

    expect(() =>
      resolveTeamAttack(
        createRequest([
          createMember("hero-1", { role: "main" }),
          createMember("hero-2", { role: "main" }),
        ]),
        () => 15,
      ),
    ).toThrow("exactly one main");
  });
});
