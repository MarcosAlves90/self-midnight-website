import { describe, expect, it } from "vitest";
import {
  defaultEvidenceAnalysisOptions,
  resolveEvidenceAnalysis,
  type EvidenceAnalysisOptions,
} from "./analyze-evidence";

describe("Investigation: analyze evidence", () => {
  it("starts at CD 15 on a fresh, intact indoor scene", () => {
    expect(resolveEvidenceAnalysis()).toEqual({ dc: 15, modifiers: [] });
  });
  it.each([0, 1, 2, 4, 5, 6, Number.MAX_SAFE_INTEGER])(
    "caps the elapsed-days increase at +10 (%i)",
    (daysSinceEvent) => {
      expect(
        resolveEvidenceAnalysis({
          ...defaultEvidenceAnalysisOptions,
          daysSinceEvent,
        }).dc,
      ).toBe(15 + Math.min(10, 2 * daysSinceEvent));
    },
  );
  it("stacks outdoors with only the higher disturbance and separates the collection modifier", () => {
    const options = {
      ...defaultEvidenceAnalysisOptions,
      outdoors: true,
      disturbance: "highly-disturbed",
      collection: "contaminated",
    } as const;
    expect(resolveEvidenceAnalysis(options)).toEqual({
      dc: 25,
      modifiers: [{ value: -5, label: "Evidência contaminada na coleta" }],
    });
  });
  it.each([-1, Number.NaN, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    "rejects invalid scene age (%s)",
    (daysSinceEvent) => {
      expect(() =>
        resolveEvidenceAnalysis({
          ...defaultEvidenceAnalysisOptions,
          daysSinceEvent,
        }),
      ).toThrow(/quantidade inteira/);
    },
  );
  it("does not resolve ruined evidence", () => {
    expect(() =>
      resolveEvidenceAnalysis({
        ...defaultEvidenceAnalysisOptions,
        collection: "ruined",
      } as unknown as EvidenceAnalysisOptions),
    ).toThrow(/arruinada/);
  });
});
