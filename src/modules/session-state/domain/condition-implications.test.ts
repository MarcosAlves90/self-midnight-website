import { describe, expect, it } from "vitest";

import {
  BOUND_CONDITION_IDS,
  DAZED_CONDITION_IDS,
  DEFENSELESS_CONDITION_IDS,
  DISABLED_CONDITION_IDS,
  ATTACK_DISABLED_CONDITION_IDS,
  ATTACK_IMPAIRED_CONDITION_IDS,
  FIGHTING_DISABLED_CONDITION_IDS,
  FIGHTING_IMPAIRED_CONDITION_IDS,
  EXHAUSTED_CONDITION_IDS,
  FATIGUED_CONDITION_IDS,
  INCAPACITATING_CONDITION_IDS,
  IMPAIRED_CONDITION_IDS,
  PARALYZED_CONDITION_IDS,
  PRONE_CONDITION_IDS,
  RESTRAINED_CONDITION_IDS,
  STUNNED_CONDITION_IDS,
  SURPRISED_CONDITION_IDS,
  UNAWARE_CONDITION_IDS,
  VULNERABLE_CONDITION_IDS,
  PERCEPTION_DISABLED_CONDITION_IDS,
  PERCEPTION_IMPAIRED_CONDITION_IDS,
  isBoundCondition,
  isDazedCondition,
  isDefenselessCondition,
  isDisabledCondition,
  isAttackDisabledCondition,
  isAttackImpairedCondition,
  isFightingDisabledCondition,
  isFightingImpairedCondition,
  isExhaustedCondition,
  isFatiguedCondition,
  isIncapacitatingCondition,
  isImpairedCondition,
  isParalyzedCondition,
  isProneCondition,
  isRestrainedCondition,
  isStunnedCondition,
  isSurprisedCondition,
  isUnawareCondition,
  isVulnerableCondition,
  isPerceptionDisabledCondition,
  isPerceptionImpairedCondition,
} from "./condition-implications";

describe("action condition predicates", () => {
  it.each(DAZED_CONDITION_IDS)(
    "recognizes the serialized dazed condition id %s",
    (conditionId) => {
      expect(isDazedCondition(conditionId)).toBe(true);
    },
  );

  it.each(STUNNED_CONDITION_IDS)(
    "recognizes the serialized stunned condition id %s",
    (conditionId) => {
      expect(isStunnedCondition(conditionId)).toBe(true);
    },
  );

  it.each(["impaired", "surprised", "asleep", "", null, 3, undefined])(
    "rejects unrelated action condition id %s",
    (conditionId) => {
      expect(isDazedCondition(conditionId)).toBe(false);
      expect(isStunnedCondition(conditionId)).toBe(false);
    },
  );
});

describe("trait-scoped condition predicates", () => {
  it("exposes the canonical Fighting and Perception catalogs", () => {
    expect(FIGHTING_DISABLED_CONDITION_IDS).toEqual(["fighting-disabled"]);
    expect(FIGHTING_IMPAIRED_CONDITION_IDS).toEqual(["fighting-impaired"]);
    expect(PERCEPTION_DISABLED_CONDITION_IDS).toEqual(["perception-disabled"]);
    expect(PERCEPTION_IMPAIRED_CONDITION_IDS).toEqual(["perception-impaired"]);
  });

  it.each([
    [FIGHTING_DISABLED_CONDITION_IDS, isFightingDisabledCondition],
    [FIGHTING_IMPAIRED_CONDITION_IDS, isFightingImpairedCondition],
    [PERCEPTION_DISABLED_CONDITION_IDS, isPerceptionDisabledCondition],
    [PERCEPTION_IMPAIRED_CONDITION_IDS, isPerceptionImpairedCondition],
  ] as const)("recognizes each canonical scoped id", (ids, predicate) => {
    for (const conditionId of ids) {
      expect(predicate(conditionId)).toBe(true);
    }
  });

  it("does not classify a scoped id as generic or attack-specific", () => {
    expect(isDisabledCondition("fighting-disabled")).toBe(false);
    expect(isImpairedCondition("fighting-impaired")).toBe(false);
    expect(isAttackDisabledCondition("perception-disabled")).toBe(false);
    expect(isAttackImpairedCondition("perception-impaired")).toBe(false);
  });
});

describe("paralyzed condition predicate", () => {
  it.each(PARALYZED_CONDITION_IDS)(
    "recognizes the serialized paralyzed condition id %s",
    (conditionId) => {
      expect(isParalyzedCondition(conditionId)).toBe(true);
    },
  );

  it.each(["imovel", "immobile", "bound", "stunned", "", null, 3, undefined])(
    "rejects an unrelated paralyzed condition id %s",
    (conditionId) => {
      expect(isParalyzedCondition(conditionId)).toBe(false);
    },
  );
});

describe("active defense condition predicates", () => {
  it.each(DEFENSELESS_CONDITION_IDS)(
    "recognizes the serialized defenseless condition id %s",
    (conditionId) => {
      expect(isDefenselessCondition(conditionId)).toBe(true);
    },
  );

  it.each(["vulneravel", "vulnerable", "surprised", "", null, 3, undefined])(
    "rejects unrelated defenseless condition id %s",
    (conditionId) => {
      expect(isDefenselessCondition(conditionId)).toBe(false);
    },
  );

  it.each(VULNERABLE_CONDITION_IDS)(
    "recognizes the serialized vulnerable condition id %s",
    (conditionId) => {
      expect(isVulnerableCondition(conditionId)).toBe(true);
    },
  );

  it.each(["indefeso", "defenseless", "", null, 3, undefined])(
    "rejects unrelated vulnerable condition id %s",
    (conditionId) => {
      expect(isVulnerableCondition(conditionId)).toBe(false);
    },
  );
});

describe("disabled condition predicate", () => {
  it.each(DISABLED_CONDITION_IDS)(
    "recognizes the serialized disabled condition id %s",
    (conditionId) => {
      expect(isDisabledCondition(conditionId)).toBe(true);
    },
  );

  it.each([
    "impaired",
    "bound",
    "debilitated",
    "attack-disabled",
    "",
    null,
    3,
    undefined,
  ])("rejects unrelated disabled condition id %s", (conditionId) => {
    expect(isDisabledCondition(conditionId)).toBe(false);
  });
});

describe("attack-specific condition predicates", () => {
  it.each(ATTACK_DISABLED_CONDITION_IDS)(
    "recognizes the serialized attack disabled condition id %s",
    (conditionId) => {
      expect(isAttackDisabledCondition(conditionId)).toBe(true);
      expect(isDisabledCondition(conditionId)).toBe(false);
    },
  );

  it.each(ATTACK_IMPAIRED_CONDITION_IDS)(
    "recognizes the serialized attack impaired condition id %s",
    (conditionId) => {
      expect(isAttackImpairedCondition(conditionId)).toBe(true);
      expect(isImpairedCondition(conditionId)).toBe(false);
    },
  );

  it.each([
    "impaired",
    "disabled",
    "fighting-impaired",
    "perception-disabled",
    "",
    null,
    3,
    undefined,
  ])("rejects unrelated attack-specific condition id %s", (conditionId) => {
    expect(isAttackDisabledCondition(conditionId)).toBe(false);
    expect(isAttackImpairedCondition(conditionId)).toBe(false);
  });
});

describe("fatigue condition predicates", () => {
  it.each(FATIGUED_CONDITION_IDS)(
    "recognizes the serialized fatigued condition id %s",
    (conditionId) => {
      expect(isFatiguedCondition(conditionId)).toBe(true);
    },
  );

  it.each(EXHAUSTED_CONDITION_IDS)(
    "recognizes the serialized exhausted condition id %s",
    (conditionId) => {
      expect(isExhaustedCondition(conditionId)).toBe(true);
    },
  );

  it.each(["impaired", "hindered", "disabled", "", null, 3, undefined])(
    "rejects unrelated fatigue condition id %s",
    (conditionId) => {
      expect(isFatiguedCondition(conditionId)).toBe(false);
      expect(isExhaustedCondition(conditionId)).toBe(false);
    },
  );
});

describe("restrained condition predicate", () => {
  it.each(RESTRAINED_CONDITION_IDS)(
    "recognizes the serialized condition id %s",
    (conditionId) => {
      expect(isRestrainedCondition(conditionId)).toBe(true);
    },
  );

  it.each([
    "hindered",
    "impedido",
    "restrito",
    "immobile",
    "",
    null,
    3,
    undefined,
  ])("rejects unrelated condition id %s", (conditionId) => {
    expect(isRestrainedCondition(conditionId)).toBe(false);
  });
});

describe("unaware condition predicate", () => {
  it.each(UNAWARE_CONDITION_IDS)(
    "recognizes the serialized condition id %s",
    (conditionId) => {
      expect(isUnawareCondition(conditionId)).toBe(true);
    },
  );

  it.each([
    "asleep",
    "incapacitated",
    "visually unaware",
    "blind",
    "",
    null,
    3,
    undefined,
  ])("rejects unrelated condition id %s", (conditionId) => {
    expect(isUnawareCondition(conditionId)).toBe(false);
  });
});

describe("prone condition predicate", () => {
  it.each(PRONE_CONDITION_IDS)(
    "recognizes the serialized condition id %s",
    (conditionId) => {
      expect(isProneCondition(conditionId)).toBe(true);
    },
  );

  it.each(["hindered", "impedido", "caido-variant", "", null, 3, undefined])(
    "rejects unrelated condition id %s",
    (conditionId) => {
      expect(isProneCondition(conditionId)).toBe(false);
    },
  );
});

describe("impaired condition predicate", () => {
  it.each(IMPAIRED_CONDITION_IDS)(
    "recognizes the serialized condition id %s",
    (conditionId) => {
      expect(isImpairedCondition(conditionId)).toBe(true);
    },
  );

  it.each(["hindered", "impedido", "disabled", "", null, 3, undefined])(
    "rejects unrelated condition id %s",
    (conditionId) => {
      expect(isImpairedCondition(conditionId)).toBe(false);
    },
  );
});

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
