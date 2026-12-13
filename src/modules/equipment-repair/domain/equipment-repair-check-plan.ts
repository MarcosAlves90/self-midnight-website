import type { CheckModifier, CheckTarget } from "../../check-resolution";

export type EquipmentRepairCheckMode = "normal" | "jury-rigged";

export interface EquipmentRepairCheckPlanInput {
  itemLabel: string;
  buildDifficulty: number;
  buildTimeRank: number;
  mode: EquipmentRepairCheckMode;
  withoutProperTools?: boolean;
  multiTool?: { label: string; penalty: -2 };
  acceleratedTimeRanks?: number;
}

export type EquipmentRepairDuration =
  | { kind: "time-rank"; rank: number }
  | { kind: "standard-action" };

export interface EquipmentRepairCheckPlan {
  mode: EquipmentRepairCheckMode;
  target: CheckTarget;
  modifiers: readonly CheckModifier[];
  duration: EquipmentRepairDuration;
}

const REPAIR_DC_REDUCTION = 5;
const JURY_RIG_DC_REDUCTION = 10;
const REPAIR_TIME_REDUCTION = 2;
const PENALTY_PER_ACCELERATED_TIME_RANK = -5;
const MISSING_TOOLS_PENALTY = -5;

function assertNonEmpty(
  value: unknown,
  message: string,
): asserts value is string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
}

function assertInteger(
  value: unknown,
  message: string,
): asserts value is number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new Error(message);
  }
}

function validateInput(input: EquipmentRepairCheckPlanInput): void {
  if (typeof input !== "object" || input === null) {
    throw new Error("equipment repair plan input must be an object");
  }
  assertNonEmpty(
    input.itemLabel,
    "equipment repair item label must not be empty",
  );
  assertInteger(
    input.buildDifficulty,
    "equipment repair build difficulty must be an integer",
  );
  assertInteger(
    input.buildTimeRank,
    "equipment repair build time rank must be an integer",
  );
  if (input.mode !== "normal" && input.mode !== "jury-rigged") {
    throw new Error("equipment repair mode is invalid");
  }
  if (
    input.withoutProperTools !== undefined &&
    typeof input.withoutProperTools !== "boolean"
  ) {
    throw new Error("equipment repair tools flag must be boolean");
  }
  if (input.acceleratedTimeRanks !== undefined) {
    assertInteger(
      input.acceleratedTimeRanks,
      "equipment repair accelerated time ranks must be a non-negative integer",
    );
    if (input.acceleratedTimeRanks < 0) {
      throw new Error(
        "equipment repair accelerated time ranks must be a non-negative integer",
      );
    }
  }
  if (input.mode === "jury-rigged" && (input.acceleratedTimeRanks ?? 0) > 0) {
    throw new Error(
      "jury-rigged repair cannot combine standard action with time-rank acceleration",
    );
  }
}

export function createEquipmentRepairCheckPlan(
  input: EquipmentRepairCheckPlanInput,
): EquipmentRepairCheckPlan {
  validateInput(input);

  const acceleratedTimeRanks = input.acceleratedTimeRanks ?? 0;
  const modifiers: CheckModifier[] = [];
  if (input.withoutProperTools === true) {
    const multiTool = input.multiTool?.penalty === -2 && input.multiTool.label.trim()
      ? input.multiTool : undefined;
    modifiers.push({
      label: multiTool ? `sem ferramentas adequadas (com ${multiTool.label.trim()})` : "sem ferramentas adequadas",
      value: multiTool?.penalty ?? MISSING_TOOLS_PENALTY,
    });
  }
  for (let rank = 1; rank <= acceleratedTimeRanks; rank += 1) {
    modifiers.push({
      label: `redução de tempo rank ${rank}`,
      value: PENALTY_PER_ACCELERATED_TIME_RANK,
    });
  }

  const targetValue =
    input.buildDifficulty -
    (input.mode === "jury-rigged"
      ? JURY_RIG_DC_REDUCTION
      : REPAIR_DC_REDUCTION);

  return {
    mode: input.mode,
    target: {
      label: `reparo de ${input.itemLabel.trim()}`,
      value: targetValue,
      kind: "cd",
    },
    modifiers,
    duration:
      input.mode === "jury-rigged"
        ? { kind: "standard-action" }
        : {
            kind: "time-rank",
            rank:
              input.buildTimeRank -
              REPAIR_TIME_REDUCTION -
              acceleratedTimeRanks,
          },
  };
}
