import { expect, it } from "vitest";
import { applySessionEvent } from "@/modules/session-state";
import { executeWakeSleeper } from "./execute-wake-sleeper";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const command = { type: "wake-sleeper", participantId: "actor", expectedVersion: 4, reason: "hearing-perception", hearingDegrees: 3 } as const;
function fixture() {
  const { encounter, session } = disarmFixture();
  const apply = (source: typeof session, id: string, conditionId: string) => applySessionEvent(source, {
    type: "apply-condition", condition: { id, conditionId, participantId: "actor", label: conditionId, components: ["condition"] },
  }).state;
  return { encounter, sleeping: apply(session, "sleep", "asleep"), apply };
}

it("allows a qualified waking sound despite Sleep itself, without removing an unrelated defense condition", () => {
  const { encounter, sleeping, apply } = fixture();
  const affected = apply(sleeping, "other", "defenseless");
  const after = executeWakeSleeper(encounter, affected, command);
  expect(after.participants.actor.conditions.map(({ id }) => id)).toEqual(["other"]);
  expect(affected.participants.actor.conditions).toHaveLength(2);
});

it.each(["deaf", "auditorily-unaware", "unaware"] as const)(
  "does not wake by hearing through an independent %s condition, but can resolve a separate awakening", (conditionId) => {
    const { encounter, sleeping, apply } = fixture();
    const affected = apply(sleeping, "independent", conditionId);
    expect(() => executeWakeSleeper(encounter, affected, command)).toThrow(/ouvir/);
    const after = executeWakeSleeper(encounter, affected, {
      type: command.type, participantId: command.participantId, expectedVersion: 4, reason: "resistance-check",
    });
    expect(after.participants.actor.conditions.map(({ id }) => id)).toEqual(["independent"]);
  },
);

it("keeps the scene's recorded auditory blocker effective", () => {
  const { encounter, sleeping } = fixture();
  const blocked = { ...encounter, perceptionBlockers: [{ participantId: "actor", sense: "auditory" }] };
  expect(() => executeWakeSleeper(blocked, sleeping, command)).toThrow(/ouvir/);
});
