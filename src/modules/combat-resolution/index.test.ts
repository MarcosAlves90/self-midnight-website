import { describe, expect, it } from "vitest";

import type {
  AidRequest,
  AttackRequest,
  CharacterSavingThrowRequest,
  DefenselessAttackRequest,
  SavingThrowRequest,
  TeamAttackRequest,
} from ".";
import {
  resolveAid,
  resolveAttack,
  resolveCharacterSavingThrowOutcome,
  resolveDefenselessAttack,
  resolveSavingThrow,
  resolveTeamAttack,
} from ".";

const attack: AttackRequest = {
  attackerId: "hero-1",
  targetId: "villain-1",
  effectId: "strike-1",
  modifiers: [{ label: "Ataque", value: 2 }],
  targetDefense: { label: "Esquiva", value: 15, kind: "defesa" },
};

const savingThrow: SavingThrowRequest = {
  attackerId: "villain-1",
  targetId: "hero-1",
  effectId: "stun-1",
  save: "fortitude",
  modifiers: [{ label: "Fortitude", value: 2 }],
  difficulty: { label: "CD", value: 15, kind: "cd" },
};

const aid: AidRequest = {
  supporterId: "hero-1",
  allyId: "ally-1",
  targetId: "villain-1",
  modifiers: [],
};

const characterSavingThrow: CharacterSavingThrowRequest = {
  attackerId: "villain-1",
  targetId: "hero-1",
  effectId: "stun-1",
  save: "fortitude",
  difficulty: { label: "CD", value: 15, kind: "cd" },
  character: {
    attributes: [{ id: "VIG", value: 3 }],
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 2,
      resistencia: 2,
      vontade: 0,
    },
  },
};

const defenselessAttack: DefenselessAttackRequest = {
  attack: {
    ...attack,
    targetDefense: { ...attack.targetDefense, value: 0, defenseless: true },
  },
  mode: "routine",
};

const teamAttack: TeamAttackRequest = {
  targetId: "villain-1",
  members: [
    {
      attack: { ...attack, attackerId: "hero-1" },
      effectRank: 5,
      resistanceId: "toughness",
      role: "main",
    },
    {
      attack: { ...attack, attackerId: "hero-2" },
      effectRank: 4,
      resistanceId: "toughness",
      role: "support",
    },
  ],
};

describe("combat-resolution public API", () => {
  it("exports the Aid resolver", () => {
    expect(resolveAid(aid, () => 10).bonus).toBe(2);
  });

  it("exports attack and saving throw adapters without internal imports", () => {
    expect(resolveAttack(attack, () => 15).outcome).toBe("hit");
    expect(resolveSavingThrow(savingThrow, () => 15).outcome).toBe("resisted");
  });

  it("exports the explicit defenseless attack resolver", () => {
    expect(resolveDefenselessAttack(defenselessAttack).attack.outcome).toBe(
      "hit",
    );
  });

  it("exports the Team Attack resolver", () => {
    expect(resolveTeamAttack(teamAttack, () => 15).bonus).toBe(2);
  });

  it("exports the character saving throw outcome adapter", () => {
    expect(
      resolveCharacterSavingThrowOutcome(characterSavingThrow, () => 15).kind,
    ).toBe("resolved");
  });
});
