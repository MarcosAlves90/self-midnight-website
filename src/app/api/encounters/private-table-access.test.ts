import { beforeEach, describe, expect, it, vi } from "vitest";

const eligibility = vi.hoisted(() => vi.fn());
vi.mock("@/lib/tabletop-account-access", () => ({
  assertEligibleTabletopAccount: eligibility,
}));
vi.mock("@/services/repository/tabletop-roster", () => ({
  TabletopError: class TabletopError extends Error {},
}));

import { readPrivateTableAccess } from "./private-table-access";
import { TabletopError } from "@/services/repository/tabletop-roster";

const db = {} as FirebaseFirestore.Firestore;
const transaction = {} as FirebaseFirestore.Transaction;
const hidden = {
  tabletop: true,
  hiddenFromOtherAdmins: true,
  adminId: "owner",
  participantUserIds: ["visitor", "player"],
};

describe("private tabletop operation guard", () => {
  beforeEach(() => {
    eligibility.mockReset();
  });

  it("does not redefine existing public authorization", async () => {
    expect(await readPrivateTableAccess(db, transaction, { tabletop: true }, "owner")).toBeNull();
    expect(await readPrivateTableAccess(db, transaction, {}, "owner")).toBeNull();
    expect(eligibility).not.toHaveBeenCalled();
  });

  it("uses the current account role, ignoring a stale administrator membership", async () => {
    eligibility.mockResolvedValueOnce({ administrator: true });
    expect(await readPrivateTableAccess(db, transaction, hidden, "visitor")).toBe("unavailable");
    expect(eligibility).toHaveBeenCalledWith(db, transaction, "visitor");
    eligibility.mockResolvedValueOnce({ administrator: true });
    expect(await readPrivateTableAccess(db, transaction, hidden, "owner")).toBe("owner-gm");
    eligibility.mockResolvedValueOnce({ administrator: false });
    expect(await readPrivateTableAccess(db, transaction, hidden, "player")).toBe("player");
  });

  it("does not admit an ineligible account or turn infrastructure failure into an allow", async () => {
    eligibility.mockRejectedValueOnce(new TabletopError(409, "unavailable"));
    expect(await readPrivateTableAccess(db, transaction, hidden, "owner")).toBe("unavailable");
    eligibility.mockRejectedValueOnce(new Error("service unavailable"));
    await expect(readPrivateTableAccess(db, transaction, hidden, "owner")).rejects.toThrow("service unavailable");
  });
});