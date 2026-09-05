import { describe, expect, it } from "vitest";

import type { CheckKind } from "../../check-resolution/domain/types";
import type { ConditionInstance } from "./types";
import { collectSessionConditionModifiers } from "./session-condition-modifiers";

function condition(
  conditionId: string,
  label = conditionId,
): ConditionInstance {
  return {
    id: `${conditionId}-1`,
    participantId: "hero-1",
    conditionId,
    label,
    components: ["check"],
  };
}

describe("session condition check modifiers", () => {
  it("projects Attack Impaired only into attack checks", () => {
    const conditions = [condition("attack-impaired", "Attack Impaired")];

    expect(collectSessionConditionModifiers(conditions, "ataque")).toEqual([
      { label: "Attack Impaired", value: -2 },
    ]);

    for (const kind of ["pericia", "salvamento", "defesa"] as CheckKind[]) {
      expect(collectSessionConditionModifiers(conditions, kind)).toEqual([]);
    }
  });

  it("projects Attack Disabled as -5 only into attack checks", () => {
    const conditions = [condition("attack-disabled", "Attack Disabled")];

    expect(collectSessionConditionModifiers(conditions, "ataque")).toEqual([
      { label: "Attack Disabled", value: -5 },
    ]);
    expect(collectSessionConditionModifiers(conditions, "pericia")).toEqual([]);
  });

  it.each(["disabled-first", "impaired-first"] as const)(
    "uses Attack Disabled precedence over Attack Impaired regardless of order (%s)",
    (order) => {
      const conditions =
        order === "disabled-first"
          ? [
              condition("attack-disabled", "Attack Disabled"),
              condition("attack-impaired", "Attack Impaired"),
            ]
          : [
              condition("attack-impaired", "Attack Impaired"),
              condition("attack-disabled", "Attack Disabled"),
            ];

      expect(collectSessionConditionModifiers(conditions, "ataque")).toEqual([
        { label: "Attack Disabled", value: -5 },
      ]);
    },
  );

  it("uses generic Disabled precedence over attack-specific Impaired", () => {
    expect(
      collectSessionConditionModifiers(
        [
          condition("attack-impaired", "Attack Impaired"),
          condition("disabled", "Disabled"),
        ],
        "ataque",
      ),
    ).toEqual([{ label: "Disabled", value: -5 }]);
  });
});
