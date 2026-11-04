import { describe, expect, it } from "vitest";

import type {
  ParticipantSessionState,
  SessionState,
  WeakenedTrait,
} from "./types";
import {
  diffSessionRecoveryPolicyAudit,
  projectSessionRecoveryPolicyAudit,
} from "./session-recovery-policy-audit";

function participant(
  kind: "character" | "object",
  weakenedTraits: readonly WeakenedTrait[],
): ParticipantSessionState {
  return {
    kind,
    conditions: [],
    damage: 0,
    fatigue: 0,
    heroPoints: 0,
    extraEffort: {
      usedTurnKey: null,
      pendingFatigue: 0,
    },
    temporaryModifiers: [],
    weakenedTraits,
  };
}

function state(
  participants: Record<string, ParticipantSessionState>,
): SessionState {
  return { participants };
}

function weakenedTrait(
  overrides: Partial<WeakenedTrait> &
    Pick<WeakenedTrait, "id" | "participantId">,
): WeakenedTrait {
  const { id, participantId, ...optionalFields } = overrides;
  return {
    id,
    participantId,
    traitId: "toughness",
    points: 2,
    maximum: 5,
    ...optionalFields,
  };
}

describe("session recovery policy audit", () => {
  it("projects effective policy in deterministic identity order", () => {
    const projected = projectSessionRecoveryPolicyAudit(
      state({
        "hero-2": participant("object", [
          weakenedTrait({
            id: "trait-b",
            participantId: "hero-2",
            recoveryPolicy: "manual",
          }),
          weakenedTrait({ id: "trait-a", participantId: "hero-2" }),
        ]),
        "hero-1": participant("character", [
          weakenedTrait({
            id: "trait-c",
            participantId: "hero-1",
            recoveryPolicy: "manual",
          }),
        ]),
      }),
    );

    expect(projected).toEqual([
      {
        participantId: "hero-1",
        weakenedTraitId: "trait-c",
        traitId: "toughness",
        recoveryPolicy: "manual",
      },
      {
        participantId: "hero-2",
        weakenedTraitId: "trait-a",
        traitId: "toughness",
        recoveryPolicy: "automatic",
      },
      {
        participantId: "hero-2",
        weakenedTraitId: "trait-b",
        traitId: "toughness",
        recoveryPolicy: "manual",
      },
    ]);
  });

  it("does not mutate state and ignores non-policy changes", () => {
    const before = state({
      "hero-1": participant("character", [
        weakenedTrait({
          id: "trait-1",
          participantId: "hero-1",
          points: 4,
          source: "power-a",
        }),
      ]),
    });
    const after = state({
      "hero-1": participant("character", [
        weakenedTrait({
          id: "trait-1",
          participantId: "hero-1",
          points: 1,
          source: "power-b",
          descriptors: ["energy"],
        }),
      ]),
    });
    const snapshot = structuredClone(before);

    expect(diffSessionRecoveryPolicyAudit(before, after)).toEqual([]);
    expect(before).toEqual(snapshot);
  });

  it("reports created, updated and removed policy entries", () => {
    const before = state({
      "hero-1": participant("character", [
        weakenedTrait({
          id: "trait-updated",
          participantId: "hero-1",
        }),
      ]),
      "hero-2": participant("object", [
        weakenedTrait({
          id: "trait-removed",
          participantId: "hero-2",
          recoveryPolicy: "manual",
        }),
      ]),
    });
    const after = state({
      "hero-1": participant("character", [
        weakenedTrait({
          id: "trait-updated",
          participantId: "hero-1",
          recoveryPolicy: "manual",
        }),
      ]),
      "hero-3": participant("object", [
        weakenedTrait({
          id: "trait-created",
          participantId: "hero-3",
          recoveryPolicy: "manual",
        }),
      ]),
    });

    expect(diffSessionRecoveryPolicyAudit(before, after)).toEqual([
      {
        participantId: "hero-1",
        weakenedTraitId: "trait-updated",
        kind: "updated",
        previous: {
          participantId: "hero-1",
          weakenedTraitId: "trait-updated",
          traitId: "toughness",
          recoveryPolicy: "automatic",
        },
        current: {
          participantId: "hero-1",
          weakenedTraitId: "trait-updated",
          traitId: "toughness",
          recoveryPolicy: "manual",
        },
      },
      {
        participantId: "hero-2",
        weakenedTraitId: "trait-removed",
        kind: "removed",
        previous: {
          participantId: "hero-2",
          weakenedTraitId: "trait-removed",
          traitId: "toughness",
          recoveryPolicy: "manual",
        },
      },
      {
        participantId: "hero-3",
        weakenedTraitId: "trait-created",
        kind: "created",
        current: {
          participantId: "hero-3",
          weakenedTraitId: "trait-created",
          traitId: "toughness",
          recoveryPolicy: "manual",
        },
      },
    ]);
  });
});
