import { describe, expect, it } from "vitest";
import { getBenefitSelections, isBenefitSelection, resizeBenefitSelections } from "@/modules/advantages/domain/benefit-profile";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { adjudicateBenefit, type AdjudicateBenefitCommand } from "./adjudicate-benefit";

const command: AdjudicateBenefitCommand = { type: "adjudicate-benefit", participantId: "actor",
  expectedVersion: 3, benefitKind: "wealth", decision: "accepted", publicSummary: "A mesa reconheceu a prerrogativa nesta cena." };
const advantage = { id: "benefit-1", advantageId: "beneficio", ranks: 3,
  benefitSelections: [{ kind: "wealth" as const, ranks: 2 }, { kind: "status" as const, ranks: 1 }] };

describe("Benefício (Deluxe p. 134)", () => {
  it("records the linked sheet's rank and the GM's ruling without changing actions, stats or resources", () => {
    const f = disarmFixture();
    const actor = { ...f.actor, advantages: [advantage] };
    const recorded = adjudicateBenefit(f.encounter, command, actor, "gm");
    const { benefitAdjudications, ...unchanged } = recorded;
    expect(unchanged).toEqual(f.encounter);
    expect(benefitAdjudications).toEqual([{
      adjudicatorId: "gm", participantId: "actor", benefitKind: "wealth", ranks: 2, decision: "accepted",
      publicSummary: command.publicSummary, round: f.encounter.round,
    }]);
    const later = adjudicateBenefit(recorded, { ...command, decision: "not-applicable" }, actor, "gm");
    expect(later.benefitAdjudications?.map((entry) => entry.decision)).toEqual(["accepted", "not-applicable"]);
  });

  it("does not operationalize unallocated ranks, invalid expenses, labels, or unlinked sheets", () => {
    const f = disarmFixture();
    const actor = { ...f.actor, advantages: [advantage] };
    expect(isBenefitSelection([{ kind: "wealth", ranks: 4 }], 3)).toBe(false);
    expect(isBenefitSelection([{ kind: "wealth", ranks: 1 }, { kind: "wealth", ranks: 1 }], 3)).toBe(false);
    expect(isBenefitSelection([{ kind: "wealth", ranks: 1, outcome: "cash" }], 3)).toBe(false);
    expect(isBenefitSelection([{ kind: "constructor", ranks: 1 }], 3)).toBe(false);
    expect(resizeBenefitSelections(getBenefitSelections(advantage), 1)).toEqual([{ kind: "wealth", ranks: 1 }]);
    expect(() => adjudicateBenefit(f.encounter, command, { ...actor, userId: "wrong-owner" }, "gm")).toThrow(/vinculada/);
    expect(() => adjudicateBenefit(f.encounter, { ...command, benefitKind: "ambidexterity" }, actor, "gm")).toThrow(/não está definido/);
    expect(() => adjudicateBenefit(f.encounter, command, { ...f.actor, advantages: [
      { id: "notes", advantageId: "beneficio", ranks: 3, notes: "wealth" },
    ] }, "gm")).toThrow(/não está definido/);
  });
});
