import { describe, expect, it } from "vitest";
import { readHeadquartersFunding } from "./headquarters-funding";

describe("headquarters funding read guard", () => {
  const row = {
    campaignId: "campaign", vehicleAssetId: "hq", vehicleName: "Sede", groupAssetIds: ["hq"],
    canonicalEquipmentCost: 7, contributionPoints: 4, ownerUserId: "gm", ownerCharacterId: "hero",
    role: "owner", headquarters: { baseId: "a".repeat(64) },
  };

  it("keeps live HQ and legacy funding together without silently dropping either", () => {
    const legacy = { ...row, vehicleAssetId: "vehicle", headquarters: undefined };
    expect(readHeadquartersFunding([row, legacy])).toEqual([row, legacy]);
    expect(readHeadquartersFunding(undefined)).toEqual([]);
  });

  it("rejects a malformed ledger before any projection or replacement", () => {
    expect(readHeadquartersFunding([row, null])).toBeUndefined();
    expect(readHeadquartersFunding([{ ...row, contributionPoints: -1 }])).toBeUndefined();
    expect(readHeadquartersFunding([{ ...row, headquarters: { baseId: "unexpected" } }])).toBeUndefined();
  });
});
