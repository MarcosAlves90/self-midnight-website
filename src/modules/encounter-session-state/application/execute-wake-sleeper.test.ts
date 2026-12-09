import { expect, it, vi } from "vitest";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import { executeWakeSleeper, rollWakeHearing } from "./execute-wake-sleeper";
import { disarmCharacter, disarmFixture } from "./unarmed-disarm.test-fixture";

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

const sound = { type: "roll-wake-hearing", expectedVersion: 4, participantId: "actor",
  sourceParticipantId: "holder", subtle: false, barrier: "none" } as const;
const hearingSheet = () => ({
  ...disarmCharacter("actor", 0, 0),
  skills: INITIAL_SKILLS.filter(({ id }) => id === "PERCEPCAO").map((skill) => ({ ...skill, value: 1 })),
});

function positioned(encounter: ReturnType<typeof fixture>["encounter"], distance: number) {
  return applyEncounterEvent(applyEncounterEvent(encounter, {
    type: "set-position", participantId: "actor", position: { x: 0, y: 0 },
  }).state, { type: "set-position", participantId: "holder", position: { x: distance, y: 0 } }).state;
}

it("keeps the sleeper down at two degrees and wakes at exactly three", () => {
  const { encounter, sleeping } = fixture();
  const scene = positioned(encounter, 0);
  expect(rollWakeHearing(scene, sleeping, sound, hearingSheet(), () => 18))
    .toMatchObject({ session: sleeping, receipt: { woke: false, degrees: 2, difficulty: 10 } });
  const result = rollWakeHearing(scene, sleeping, sound, hearingSheet(), () => 19);
  expect(result.receipt).toMatchObject({ woke: true, degrees: 3 });
  expect(result.session.participants.actor.conditions).toHaveLength(0);
});

it("uses map distance, door/wall difficulty and only the linked sheet", () => {
  const { encounter, sleeping, apply } = fixture();
  const scene = positioned(encounter, 20);
  expect(rollWakeHearing(scene, sleeping, sound, hearingSheet(), () => 19).receipt)
    .toMatchObject({ degrees: 2, woke: false });
  for (const [barrier, difficulty] of [["door", 15], ["wall", 25]] as const)
    expect(rollWakeHearing(scene, sleeping, { ...sound, barrier }, hearingSheet(), () => 19).receipt)
      .toMatchObject({ difficulty, woke: false });
  const roll = vi.fn(() => 20);
  expect(() => rollWakeHearing(scene, sleeping, sound, disarmCharacter("holder", 0, 0), roll)).toThrow(/ficha vinculada/);
  expect(() => rollWakeHearing(scene, apply(sleeping, "independent", "deaf"), sound, hearingSheet(), roll)).toThrow(/ouvir/);
  expect(roll).not.toHaveBeenCalled();
});
