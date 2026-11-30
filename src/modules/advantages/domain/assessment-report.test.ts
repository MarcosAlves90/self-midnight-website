import { expect, it } from "vitest";
import { projectAssessmentReport } from "./assessment-report";

const comparisons = [
  { id: "attack", label: "Ataque", own: 8, opponent: 11 },
  { id: "dodge", label: "Esquiva", own: 13, opponent: 9 },
] as const;

it("only reveals relative bonuses first and allows one exact choice per additional success degree", () => {
  const first = projectAssessmentReport({ comparisons, outcome: "success", degree: 1 });
  expect(first).toEqual({ kind: "comparison", bonuses: [
    { id: "attack", label: "Ataque", relative: "higher" },
    { id: "dodge", label: "Esquiva", relative: "lower" },
  ] });
  expect(() => projectAssessmentReport({ comparisons, outcome: "success", degree: 1,
    exactBonusIds: ["attack"] })).toThrow(/exatos/);
  expect(projectAssessmentReport({ comparisons, outcome: "success", degree: 2,
    exactBonusIds: ["dodge"] })).toEqual({ kind: "comparison", bonuses: [
    { id: "attack", label: "Ataque", relative: "higher" },
    { id: "dodge", label: "Esquiva", relative: "lower", exact: 9 },
  ] });
});

it("never exposes real values when a failed secret assessment is misdirected", () => {
  expect(projectAssessmentReport({ comparisons, outcome: "failure", degree: 1 })).toEqual({ kind: "nothing-learned" });
  const falseInfo = [{ id: "attack", relative: "lower" }] as const;
  expect(() => projectAssessmentReport({ comparisons, outcome: "failure", degree: 1,
    misdirection: falseInfo })).toThrow(/falha/);
  expect(projectAssessmentReport({ comparisons, outcome: "failure", degree: 2,
    misdirection: falseInfo })).toEqual({ kind: "comparison", bonuses: [
    { id: "attack", label: "Ataque", relative: "lower" },
  ] });
});
