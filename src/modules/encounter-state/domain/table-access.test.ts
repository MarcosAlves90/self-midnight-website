import { describe, expect, it } from "vitest";
import { resolveTableAccess, type TableAccessActor } from "./table-access";

const table = {
  adminId: "owner",
  participantUserIds: ["owner", "admin-legacy-row", "player"],
};

function actor(uid: string, isAdministrator = false, isEligible = true): TableAccessActor {
  return { uid, isAdministrator, isEligible };
}

describe("resolveTableAccess", () => {
  it.each([
    [actor("owner", true), "owner-gm", "owner-gm"],
    [actor("admin", true), "gm", "unavailable"],
    [actor("admin-legacy-row", true), "gm", "unavailable"],
    [actor("player"), "player", "player"],
    [actor("nonmember"), "unavailable", "unavailable"],
    [actor("owner", true, false), "unavailable", "unavailable"],
    [actor("player", false, false), "unavailable", "unavailable"],
    [actor("", true), "unavailable", "unavailable"],
    [null, "unavailable", "unavailable"],
  ] as const)("resolves %j for both visibility states", (viewer, shared, hidden) => {
    expect(resolveTableAccess(table, viewer)).toBe(shared);
    expect(resolveTableAccess({ ...table, hiddenFromOtherAdmins: false }, viewer)).toBe(shared);
    expect(resolveTableAccess({ ...table, hiddenFromOtherAdmins: true }, viewer)).toBe(hidden);
  });

  it("does not promote a player to private-table GM or admit a demoted unrelated admin", () => {
    const hidden = { ...table, hiddenFromOtherAdmins: true };
    expect(resolveTableAccess(hidden, actor("player"))).toBe("player");
    expect(resolveTableAccess(hidden, actor("player", true))).toBe("unavailable");
    expect(resolveTableAccess(hidden, actor("admin"))).toBe("unavailable");
    expect(resolveTableAccess(hidden, actor("owner"))).not.toBe("owner-gm");
  });

  it("rechecks visibility after a change without mutating player membership", () => {
    const admin = actor("admin", true);
    expect(resolveTableAccess(table, admin)).toBe("gm");
    expect(resolveTableAccess({ ...table, hiddenFromOtherAdmins: true }, admin)).toBe("unavailable");
    expect(resolveTableAccess({ ...table, hiddenFromOtherAdmins: true }, actor("player"))).toBe("player");
    expect(resolveTableAccess({ ...table, hiddenFromOtherAdmins: false }, admin)).toBe("gm");
  });
});