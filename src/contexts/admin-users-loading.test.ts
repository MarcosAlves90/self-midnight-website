import { describe, expect, it } from "vitest";
import { shouldAutoLoadAdminUsers } from "./admin-users-loading";

describe("admin user auto-loading policy", () => {
  it("does not load Firebase users in local runtime mode", () => {
    expect(
      shouldAutoLoadAdminUsers({
        isAdminMode: true,
        isLocalMode: true,
        userCount: 0,
        loadState: "idle",
      }),
    ).toBe(false);
  });

  it("allows an empty Firebase-backed admin context to load from idle", () => {
    expect(
      shouldAutoLoadAdminUsers({
        isAdminMode: true,
        isLocalMode: false,
        userCount: 0,
        loadState: "idle",
      }),
    ).toBe(true);
  });

  it.each([
    ["loading", "a request already in flight"],
    ["loaded", "a request already completed"],
    ["failed", "a request already failed"],
  ] as const)("does not repeat automatic loading when %s", (_state, reason) => {
    expect(
      shouldAutoLoadAdminUsers({
        isAdminMode: true,
        isLocalMode: false,
        userCount: 0,
        loadState: _state,
      }),
      reason,
    ).toBe(false);
  });

  it.each([
    [false, 0, "admin mode is inactive"],
    [true, 1, "users are already available"],
  ] as const)("does not load when %s", (isAdminMode, userCount, reason) => {
    expect(
      shouldAutoLoadAdminUsers({
        isAdminMode,
        isLocalMode: false,
        userCount,
        loadState: "idle",
      }),
      reason,
    ).toBe(false);
  });
});
