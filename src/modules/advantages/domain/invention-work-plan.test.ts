import { expect, it } from "vitest";
import { createInventionWorkPlan } from "./invention-work-plan";

it("separates technology, magical devices and rituals without inventing a permanent asset", () => {
  expect(createInventionWorkPlan({ method: "inventor", step: "design", auditedPowerPointCost: 5 })).toMatchObject({
    checkSkill: "technology", difficulty: 15, work: { unit: "seconds", amount: 18_000 },
    checkVisibility: "gm", useOnSuccess: "design-only", heroPointCost: 0,
  });
  expect(createInventionWorkPlan({ method: "artifice", step: "execute", auditedPowerPointCost: 5, timeRankReduction: 2 })).toMatchObject({
    checkSkill: "expertise-magic", difficulty: 15, work: { unit: "seconds", amount: 18_000 },
    circumstancePenalty: -10, useOnSuccess: "one-scene",
  });
  expect(createInventionWorkPlan({ method: "ritualista", step: "design", auditedPowerPointCost: 10 }).work.amount).toBe(144_000);
  expect(createInventionWorkPlan({ method: "ritualista", step: "execute", auditedPowerPointCost: 10 }).work.amount).toBe(6_000);
});

it("fast assembly costs one Hero Point, skips design, raises DC and cannot be routine or accelerated", () => {
  const input = { method: "ritualista", step: "jury-rig", auditedPowerPointCost: 10 } as const;
  expect(createInventionWorkPlan(input)).toMatchObject({
    difficulty: 25, work: { unit: "rounds", amount: 10 },
    heroPointCost: 1, routineAllowed: false, useOnSuccess: "one-scene",
  });
  expect(() => createInventionWorkPlan({ ...input, timeRankReduction: 1 })).toThrow(/redução/);
  expect(() => createInventionWorkPlan({ ...input, auditedPowerPointCost: Number.MAX_SAFE_INTEGER })).toThrow(/custo/);
});
