import { describe, expect, it } from "vitest";

import {
  normalizeAfflictionExtraConditions,
  updateAfflictionExtraCondition,
} from "./aflicao-option-values";

const degree = {
  key: "aflicaoGrau1",
  extraKey: "aflicaoGrau1Extras",
  options: [
    { id: "tonto", label: "Tonto" },
    { id: "impedido", label: "Impedido" },
  ],
} as const;

describe("affliction extra condition options", () => {
  it("fills one default condition for each extra modifier application", () => {
    expect(normalizeAfflictionExtraConditions({}, degree, 2)).toEqual([
      "tonto",
      "tonto",
    ]);
  });

  it("preserves valid selections and removes obsolete applications", () => {
    expect(
      normalizeAfflictionExtraConditions(
        { aflicaoGrau1Extras: ["impedido", "tonto", "impedido"] },
        degree,
        2,
      ),
    ).toEqual(["impedido", "tonto"]);
  });

  it("updates only the selected extra condition application", () => {
    expect(
      updateAfflictionExtraCondition(
        { aflicaoGrau1Extras: ["tonto", "impedido"] },
        degree.extraKey,
        1,
        "tonto",
      ),
    ).toEqual({ aflicaoGrau1Extras: ["tonto", "tonto"] });
  });
});
