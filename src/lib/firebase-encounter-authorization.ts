import type { DecodedIdToken } from "firebase-admin/auth";

import {
  createAuthorizedHomingLockBreakEventRecord,
  createHomingLockBreakAuthorization,
  extractEncounterRolesFromClaims,
} from "@/modules/encounter-state";
import type {
  EncounterEventRecord,
  EncounterEventRecordMetadata,
} from "@/modules/encounter-state";
import type {
  HomingLockBreakAuthorization,
  HomingLockBreakObservation,
} from "@/modules/power-uses/domain/homing-lock";

/**
 * Maps a token that has already been verified by Firebase Admin.
 *
 * Verification is intentionally owned by the route/service caller. Keeping
 * this function pure makes it impossible for the domain to depend on Firebase
 * while making the trust boundary explicit in its name and type.
 */
export function createHomingLockBreakAuthorizationFromVerifiedToken(
  token: DecodedIdToken,
): HomingLockBreakAuthorization {
  return createHomingLockBreakAuthorization({
    subjectId: token.uid,
    roles: extractEncounterRolesFromClaims(token),
  });
}

export function createAuthorizedHomingLockBreakEventRecordFromVerifiedToken(
  token: DecodedIdToken,
  observation: HomingLockBreakObservation,
  metadata: EncounterEventRecordMetadata,
): EncounterEventRecord {
  return createAuthorizedHomingLockBreakEventRecord(
    observation,
    createHomingLockBreakAuthorizationFromVerifiedToken(token),
    metadata,
  );
}
