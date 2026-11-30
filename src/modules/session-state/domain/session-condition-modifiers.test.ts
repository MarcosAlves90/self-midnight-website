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

  it.each([
    ["fighting", "fighting-impaired", "Fighting Impaired"],
    ["perception", "perception-impaired", "Perception Impaired"],
  ] as const)(
    "projects %s-specific Impaired only inside its declared trait scope",
    (checkTrait, conditionId, label) => {
      const conditions = [condition(conditionId, label)];

      expect(
        collectSessionConditionModifiers(conditions, "pericia", checkTrait),
      ).toEqual([{ label, value: -2 }]);
      expect(
        collectSessionConditionModifiers(
          conditions,
          checkTrait === "fighting" ? "ataque" : "pericia",
          checkTrait === "fighting" ? "perception" : "fighting",
        ),
      ).toEqual([]);
      expect(collectSessionConditionModifiers(conditions, "pericia")).toEqual(
        [],
      );
    },
  );

  it.each([
    ["fighting", "fighting-disabled", "Fighting Disabled"],
    ["perception", "perception-disabled", "Perception Disabled"],
  ] as const)(
    "projects %s-specific Disabled as -5 only inside its declared trait scope",
    (checkTrait, conditionId, label) => {
      const conditions = [condition(conditionId, label)];

      expect(
        collectSessionConditionModifiers(conditions, "pericia", checkTrait),
      ).toEqual([{ label, value: -5 }]);
      expect(
        collectSessionConditionModifiers(
          conditions,
          "pericia",
          checkTrait === "fighting" ? "perception" : "fighting",
        ),
      ).toEqual([]);
      expect(collectSessionConditionModifiers(conditions, "pericia")).toEqual(
        [],
      );
    },
  );

  it.each(["disabled-first", "impaired-first"] as const)(
    "uses scoped Disabled precedence over generic and scoped Impaired (%s)",
    (order) => {
      const conditions =
        order === "disabled-first"
          ? [
              condition("perception-disabled", "Perception Disabled"),
              condition("impaired", "Impaired"),
              condition("perception-impaired", "Perception Impaired"),
            ]
          : [
              condition("perception-impaired", "Perception Impaired"),
              condition("impaired", "Impaired"),
              condition("perception-disabled", "Perception Disabled"),
            ];

      expect(
        collectSessionConditionModifiers(conditions, "pericia", "perception"),
      ).toEqual([{ label: "Perception Disabled", value: -5 }]);
    },
  );
});

it("keeps overlapping sources independent without doubling the same basic condition", () => {
  const bound = condition("bound");
  const exhausted = condition("exhausted");
  const first = condition("disabled");
  const next = { ...condition("perception-disabled"), id: "different-source" };
  expect(collectSessionConditionModifiers([bound, exhausted], "pericia")).toEqual([{ label: "bound", value: -2 }]);
  expect(collectSessionConditionModifiers([bound, first, next], "pericia", "perception")).toEqual([{ label: "disabled", value: -5 }]);
  expect(collectSessionConditionModifiers([bound, next], "pericia", "perception")).toEqual([{ label: "perception-disabled", value: -5 }]);
  expect(collectSessionConditionModifiers([bound, next], "pericia", "fighting")).toEqual([{ label: "bound", value: -2 }]);
});

it("projects exact Portuguese Affliction IDs without interpreting display labels", () => {
  const note = condition("any-note", "Desabilitado");
  expect(collectSessionConditionModifiers([note], "salvamento")).toEqual([]);
  expect(collectSessionConditionModifiers([condition("prejudicado"), note], "salvamento"))
    .toEqual([{ label: "prejudicado", value: -2 }]);
  expect(collectSessionConditionModifiers([condition("prejudicado"), condition("desabilitado")], "salvamento"))
    .toEqual([{ label: "desabilitado", value: -5 }]);
});
