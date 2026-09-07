import { describe, expect, it } from "vitest";
import type { DecodedIdToken } from "firebase-admin/auth";

import {
  ENCOUNTER_ROLES_CLAIM,
  HOMING_LOCK_BREAK_OBSERVER_ROLE,
} from "@/modules/encounter-state";
import { assertHomingLockBreakAuthorized } from "@/modules/power-uses/domain/homing-lock";
import {
  createAuthorizedHomingLockBreakEventRecordFromVerifiedToken,
  createHomingLockBreakAuthorizationFromVerifiedToken,
} from "./firebase-encounter-authorization";

const observation = {
  observerId: "actor-1",
  reason: "countered" as const,
  occurrences: [{ kind: "single" as const, scheduleId: "schedule-1" }],
};

function createVerifiedToken(
  claims: Record<string, unknown> = {},
): DecodedIdToken {
  return {
    aud: "midnight-test",
    auth_time: 1,
    exp: 2,
    firebase: {
      identities: {},
      sign_in_provider: "custom",
    },
    iat: 1,
    iss: "https://securetoken.google.com/midnight-test",
    sub: "actor-1",
    uid: "actor-1",
    ...claims,
  } as DecodedIdToken;
}

describe("Firebase encounter authorization mapper", () => {
  it("maps roles from a verified token to the token subject", () => {
    const authorization = createHomingLockBreakAuthorizationFromVerifiedToken(
      createVerifiedToken({
        [ENCOUNTER_ROLES_CLAIM]: [HOMING_LOCK_BREAK_OBSERVER_ROLE],
      }),
    );

    expect(authorization).toEqual({ authorizedObserverIds: ["actor-1"] });
    expect(() =>
      assertHomingLockBreakAuthorized(observation, authorization),
    ).not.toThrow();
  });

  it("does not promote admin or malformed roles", () => {
    expect(
      createHomingLockBreakAuthorizationFromVerifiedToken(
        createVerifiedToken({ admin: true }),
      ),
    ).toEqual({ authorizedObserverIds: [] });

    expect(
      createHomingLockBreakAuthorizationFromVerifiedToken(
        createVerifiedToken({
          [ENCOUNTER_ROLES_CLAIM]: [HOMING_LOCK_BREAK_OBSERVER_ROLE, 42],
        }),
      ),
    ).toEqual({ authorizedObserverIds: [] });
  });

  it("composes a verified token into an authorized journal record", () => {
    const record = createAuthorizedHomingLockBreakEventRecordFromVerifiedToken(
      createVerifiedToken({
        [ENCOUNTER_ROLES_CLAIM]: [HOMING_LOCK_BREAK_OBSERVER_ROLE],
      }),
      observation,
      {
        eventId: "event-1",
        revision: 3,
        recordedAt: 2_000,
        source: "encounter-route",
      },
    );

    expect(record).toEqual({
      eventId: "event-1",
      revision: 3,
      recordedAt: 2_000,
      source: "encounter-route",
      event: {
        type: "break-homing-locks",
        observation,
      },
    });
    expect(() =>
      createAuthorizedHomingLockBreakEventRecordFromVerifiedToken(
        createVerifiedToken(),
        observation,
        {
          eventId: "event-2",
          revision: 4,
          recordedAt: 2_001,
          source: "encounter-route",
        },
      ),
    ).toThrow("homing lock break observer is not authorized");
  });
});
