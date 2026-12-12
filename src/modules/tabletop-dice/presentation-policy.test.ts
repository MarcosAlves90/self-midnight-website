import { describe, expect, it } from "vitest";
import { canPresentDice, type DiceRollScope } from "./presentation-policy";

const shared: DiceRollScope = { rollerId: "gm-one", rollerRole: "gm", audience: "eligible-table", gmSharingAtRoll: true };
const viewer = { uid: "player", tableAccess: true, subjectAccess: true, viewerPreference: true, tableEligible: true };

describe("tabletop dice presentation permission", () => {
  it("does not allow another GM to publish their colleague's roll", () => {
    expect(canPresentDice(shared, viewer)).toBe(true);
    expect(canPresentDice({ ...shared, rollerId: "gm-two", gmSharingAtRoll: false }, viewer)).toBe(false);
  });
  it("shows private faces only to their roller regardless of the sharing flag", () => {
    const privateRoll = { ...shared, audience: "roller-only" } as const;
    expect(canPresentDice(privateRoll, viewer)).toBe(false);
    expect(canPresentDice(privateRoll, { ...viewer, uid: "gm-one" })).toBe(true);
  });
  it.each(["tableAccess", "subjectAccess", "viewerPreference", "tableEligible"] as const)(
    "never presents even a public player roll if %s is false",
    (key) => expect(canPresentDice({ ...shared, rollerRole: "player" }, { ...viewer, [key]: false })).toBe(false),
  );
});
