import { expect, it } from "vitest";
import { acknowledgeSummonRecovery, assertSummonBudget, canSustainBasicSummon, removeBasicSummon, summonCanAct } from "./basic-summon";

const template = { id: "clockwork", powerLevel: 3, spentPowerPoints: 45, hasMinions: false } as const;
const present = { kind: "present", token: "scene-token", createdRound: 3, lastMaintainedRound: 3 } as const;

it("enforces both NP and 15 PP/rank independently and excludes nested minions", () => {
  expect(() => assertSummonBudget(3, template)).not.toThrow();
  expect(() => assertSummonBudget(3, { ...template, powerLevel: 4, spentPowerPoints: 10 })).toThrow();
  expect(() => assertSummonBudget(3, { ...template, spentPowerPoints: 46 })).toThrow();
  expect(() => assertSummonBudget(3, { ...template, hasMinions: true })).toThrow();
});

it("waits until the next round and ends when the source fails or its owner stops maintaining", () => {
  expect(summonCanAct(present, 3)).toBe(false);
  expect(summonCanAct(present, 4)).toBe(true);
  expect(canSustainBasicSummon(present, 4, true, 3)).toBe(true);
  expect(canSustainBasicSummon(present, 4, true, 4)).toBe(false);
  expect(canSustainBasicSummon(present, 4, false, 3)).toBe(false);
});

it("requires verified recovery if incapacitated instead of redeploying a fresh minion", () => {
  const fallen = removeBasicSummon(present, true);
  expect(fallen).toEqual({ kind: "absent", canReturn: false });
  expect(removeBasicSummon(fallen, false)).toBe(fallen);
  expect(acknowledgeSummonRecovery(fallen, false)).toBe(fallen);
  expect(acknowledgeSummonRecovery(fallen, true)).toEqual({ kind: "absent", canReturn: true });
  expect(removeBasicSummon(present, false)).toEqual({ kind: "absent", canReturn: true });
});
