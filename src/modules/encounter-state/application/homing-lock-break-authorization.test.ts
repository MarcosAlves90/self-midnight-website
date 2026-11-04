import { describe, expect, it } from "vitest";

import { assertHomingLockBreakAuthorized } from "../../power-uses/domain/homing-lock";
import {
  createHomingLockBreakAuthorization,
  HOMING_LOCK_BREAK_OBSERVER_ROLE,
} from "..";

const observation = {
  observerId: "gm-1",
  reason: "countered" as const,
  occurrences: [{ kind: "single" as const, scheduleId: "schedule-1" }],
};

describe("Homing lock break role boundary", () => {
  it("authorizes the principal itself when it has the explicit encounter role", () => {
    const principal = {
      subjectId: "gm-1",
      roles: [HOMING_LOCK_BREAK_OBSERVER_ROLE],
    };

    const authorization = createHomingLockBreakAuthorization(principal);

    expect(authorization).toEqual({ authorizedObserverIds: ["gm-1"] });
    expect(() =>
      assertHomingLockBreakAuthorized(observation, authorization),
    ).not.toThrow();
  });

  it("does not promote platform admin into encounter authority", () => {
    const authorization = createHomingLockBreakAuthorization({
      subjectId: "platform-admin-1",
      roles: ["admin", "platform-admin"],
    });

    expect(authorization).toEqual({ authorizedObserverIds: [] });
    expect(() =>
      assertHomingLockBreakAuthorized(
        { ...observation, observerId: "platform-admin-1" },
        authorization,
      ),
    ).toThrow("homing lock break observer is not authorized");
  });

  it("rejects invalid principals without mutating a valid role list", () => {
    const roles = Object.freeze([HOMING_LOCK_BREAK_OBSERVER_ROLE]);
    const principal = Object.freeze({ subjectId: "gm-1", roles });

    expect(createHomingLockBreakAuthorization(principal)).toEqual({
      authorizedObserverIds: ["gm-1"],
    });
    expect(principal).toEqual({
      subjectId: "gm-1",
      roles: [HOMING_LOCK_BREAK_OBSERVER_ROLE],
    });

    expect(() =>
      createHomingLockBreakAuthorization({
        subjectId: " ",
        roles: [],
      }),
    ).toThrow("encounter authorization subject id must not be empty");

    expect(() =>
      createHomingLockBreakAuthorization({
        subjectId: "gm-1",
        roles: [" "] as never,
      }),
    ).toThrow("encounter authorization role must not be empty");

    expect(() =>
      createHomingLockBreakAuthorization({
        subjectId: "gm-1",
        roles: "not-a-list" as never,
      }),
    ).toThrow("encounter authorization roles must be a list");
  });
});
