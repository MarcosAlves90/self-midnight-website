import { describe, expect, it } from "vitest";
import { visibleTableIds } from "./table-discovery";

const table = { tabletop: true, adminId: "owner", participantUserIds: ["guest", "co-admin"] };
const records = [
  { ...table, id: "hidden", hiddenFromOtherAdmins: true },
  { ...table, id: "open" },
  { ...table, id: "open" },
  { ...table, id: "closed", status: "ended" },
  { id: "legacy", adminId: "co-admin", participantUserIds: ["guest"] },
  { id: "other-legacy", adminId: "someone", participantUserIds: [] },
];

describe("table discovery response", () => {
  it.each([
    ["owner", true, ["hidden", "open"]],
    ["co-admin", true, ["legacy", "open"]],
    ["guest", false, ["hidden", "legacy", "open"]],
    ["nonmember", false, []],
  ] as const)("lists only available IDs for %s", (uid, isAdministrator, ids) => {
    expect(visibleTableIds(records, { uid, isAdministrator, isEligible: true })).toEqual(ids);
  });

  it("suppresses ended and hidden IDs even if metadata is present in the server query", () => {
    expect(visibleTableIds(records, {
      uid: "co-admin", isAdministrator: true, isEligible: false,
    })).toEqual([]);
  });
});