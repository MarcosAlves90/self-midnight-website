import { describe, expect, it } from "vitest";
import { planPowerPointGrantErasure } from "./account-erasure-grant-plan";

describe("historical campaign grant anonymization", () => {
  it("retains balances and other recipients while removing identity and associated free text", () => {
    const other = { userId: "other", characterId: "their-sheet", balanceBefore: 5, balanceAfter: 7 };
    const grant = {
      createdBy: "keeper",
      reason: "Personal reference",
      recipients: [
        { userId: "subject", characterId: "private-sheet", balanceBefore: 2, balanceAfter: 4 },
        other,
      ],
    };
    let next = 0;
    const patch = planPowerPointGrantErasure("subject", grant, new Set(["private-sheet"]),
      () => "removed:" + (++next));
    expect(patch).toEqual({
      createdBy: "keeper", reason: "Registro histórico anonimizado.",
      recipients: [{ userId: "removed:1", characterId: "removed:2", balanceBefore: 2, balanceAfter: 4 }, other],
    });
    expect(grant.recipients[0].userId).toBe("subject");
  });

  it("does not treat a contested sheet id as authority to rewrite a foreign entry", () => {
    expect(planPowerPointGrantErasure("subject", {
      createdBy: "subject",
      recipients: [{ userId: "other", characterId: "private-sheet", balanceBefore: 1, balanceAfter: 3 }],
    }, new Set(["private-sheet"]))).toBeUndefined();
  });
});
