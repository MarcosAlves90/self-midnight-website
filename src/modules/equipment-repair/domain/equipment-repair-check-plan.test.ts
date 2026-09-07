import { describe, expect, it } from "vitest";

import { resolveSkillCheck } from "../../skill-resolution";
import {
  createEquipmentRepairCheckPlan,
  type EquipmentRepairCheckPlanInput,
} from "./equipment-repair-check-plan";

const normalInput: EquipmentRepairCheckPlanInput = {
  itemLabel: "Motor do jipe",
  buildDifficulty: 20,
  buildTimeRank: 12,
  mode: "normal",
};

describe("createEquipmentRepairCheckPlan", () => {
  it("composes normal repair DC and time-rank reductions", () => {
    expect(createEquipmentRepairCheckPlan(normalInput)).toEqual({
      mode: "normal",
      target: { label: "reparo de Motor do jipe", value: 15, kind: "cd" },
      modifiers: [],
      duration: { kind: "time-rank", rank: 10 },
    });
  });

  it("adds tool and acceleration penalties without mutating the input", () => {
    const input: EquipmentRepairCheckPlanInput = {
      ...normalInput,
      withoutProperTools: true,
      acceleratedTimeRanks: 2,
    };
    const plan = createEquipmentRepairCheckPlan(input);

    expect(plan).toEqual({
      mode: "normal",
      target: { label: "reparo de Motor do jipe", value: 15, kind: "cd" },
      modifiers: [
        { label: "sem ferramentas adequadas", value: -5 },
        { label: "redução de tempo rank 1", value: -5 },
        { label: "redução de tempo rank 2", value: -5 },
      ],
      duration: { kind: "time-rank", rank: 8 },
    });
    expect(input).toEqual({
      ...normalInput,
      withoutProperTools: true,
      acceleratedTimeRanks: 2,
    });
  });

  it("composes jury-rigged repair as total DC minus ten and a standard action", () => {
    expect(
      createEquipmentRepairCheckPlan({
        ...normalInput,
        buildDifficulty: 25,
        buildTimeRank: 14,
        mode: "jury-rigged",
        withoutProperTools: true,
      }),
    ).toEqual({
      mode: "jury-rigged",
      target: { label: "reparo de Motor do jipe", value: 15, kind: "cd" },
      modifiers: [{ label: "sem ferramentas adequadas", value: -5 }],
      duration: { kind: "standard-action" },
    });
  });

  it("feeds the existing skill resolver without resolving the result itself", () => {
    const plan = createEquipmentRepairCheckPlan(normalInput);
    const resolved = resolveSkillCheck(
      {
        skillId: "TECNOLOGIA",
        modifiers: plan.modifiers,
        target: plan.target,
      },
      () => 15,
    );

    expect(resolved.check.request.target).toEqual(plan.target);
    expect(resolved.check.outcome).toBe("success");
  });

  it("rejects invalid profiles and incompatible acceleration", () => {
    expect(() =>
      createEquipmentRepairCheckPlan({
        ...normalInput,
        itemLabel: " ",
      }),
    ).toThrow("equipment repair item label must not be empty");
    expect(() =>
      createEquipmentRepairCheckPlan({
        ...normalInput,
        buildDifficulty: 20.5,
      }),
    ).toThrow("equipment repair build difficulty must be an integer");
    expect(() =>
      createEquipmentRepairCheckPlan({
        ...normalInput,
        acceleratedTimeRanks: -1,
      }),
    ).toThrow(
      "equipment repair accelerated time ranks must be a non-negative integer",
    );
    expect(() =>
      createEquipmentRepairCheckPlan({
        ...normalInput,
        mode: "jury-rigged",
        acceleratedTimeRanks: 1,
      }),
    ).toThrow(
      "jury-rigged repair cannot combine standard action with time-rank acceleration",
    );
  });
});
