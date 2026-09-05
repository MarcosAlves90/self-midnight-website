import { describe, expect, it } from "vitest";

import {
  BOUND_CONDITION_IDS,
  INCAPACITATING_CONDITION_IDS,
  SURPRISED_CONDITION_IDS,
  isBoundCondition,
  isIncapacitatingCondition,
  isSurprisedCondition,
} from "./condition-implications";

describe("bound condition predicate", () => {
  it.each(BOUND_CONDITION_IDS)(
    "recognizes the serialized condition id %s",
    (conditionId) => {
      expect(isBoundCondition(conditionId)).toBe(true);
    },
  );

  it.each(["", "imovel", "indefeso", "paralyzed", null, 3, undefined])(
    "rejects unrelated condition id %s",
    (conditionId) => {
      expect(isBoundCondition(conditionId)).toBe(false);
    },
  );
});

describe("incapacitating condition predicate", () => {
  it.each(INCAPACITATING_CONDITION_IDS)(
    "recognizes the serialized condition id %s",
    (conditionId) => {
      expect(isIncapacitatingCondition(conditionId)).toBe(true);
    },
  );

  it.each(["", "atordoado", "adormecido", "vulneravel", "morto", null, 3])(
    "rejects unrelated condition id %s",
    (conditionId) => {
      expect(isIncapacitatingCondition(conditionId)).toBe(false);
    },
  );
});

describe("surprised condition predicate", () => {
  it.each(SURPRISED_CONDITION_IDS)(
    "recognizes the serialized condition id %s",
    (conditionId) => {
      expect(isSurprisedCondition(conditionId)).toBe(true);
    },
  );

  it.each([
    "",
    "atordoado",
    "stunned",
    "vulneravel",
    "surprising",
    null,
    3,
    {},
    undefined,
  ])("rejects unrelated condition id %s", (conditionId) => {
    expect(isSurprisedCondition(conditionId)).toBe(false);
  });
});
