import { expect, it } from "vitest";
import { parseEncounterEvent } from "@/app/api/encounters/encounter-api";
import {
  assertEncounterEventAuthorized,
  createEncounterState,
} from "@/modules/encounter-state";
import {
  advanceSessionDurations,
  applySessionEvent,
  createSessionState,
} from "./session-state";
import { getSessionActionRestriction } from "./session-action-restriction";

const breakEvent = {
  type: "break-entrancement-threat",
  participantId: "hero",
  conditionInstanceId: "trance",
} as const;

function setup(conditionId: string) {
  const ready = applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero",
    kind: "character",
  }).state;
  return applySessionEvent(ready, {
    type: "apply-condition",
    condition: {
      id: "trance",
      participantId: "hero",
      conditionId,
      label: "Em Transe",
      components: ["action"],
    },
  }).state;
}

it.each(["transe", "entranced"])(
  "blocks actions for %s and immediately releases them on an obvious threat",
  (id) => {
    const initial = setup(id);
    expect(getSessionActionRestriction(initial, "hero")).toBe("stunned");
    const broken = applySessionEvent(initial, breakEvent);
    expect(broken.changed).toBe(true);
    expect(
      getSessionActionRestriction(
        JSON.parse(JSON.stringify(broken.state)),
        "hero",
      ),
    ).toBe("none");
    expect(initial.participants.hero.conditions).toHaveLength(1);
    expect(applySessionEvent(broken.state, breakEvent)).toEqual({
      state: broken.state,
      changed: false,
    });
  },
);

it("honors duration expiration after reopening", () => {
  const initial = setup("transe");
  const withDuration = {
    ...initial,
    participants: {
      ...initial.participants,
      hero: {
        ...initial.participants.hero,
        conditions: initial.participants.hero.conditions.map((c) => ({
          ...c,
          duration: { kind: "rounds", remaining: 1 } as const,
        })),
      },
    },
  };
  const reopened = JSON.parse(JSON.stringify(withDuration)) as typeof initial;
  expect(getSessionActionRestriction(reopened, "hero")).toBe("stunned");
  expect(
    getSessionActionRestriction(advanceSessionDurations(reopened), "hero"),
  ).toBe("none");
});

it("does not remove unrelated conditions or interpret a missing instance as a cure", () => {
  const unrelated = setup("atordoado");
  expect(applySessionEvent(unrelated, breakEvent)).toEqual({
    state: unrelated,
    changed: false,
  });
  expect(
    applySessionEvent(setup("transe"), {
      ...breakEvent,
      conditionInstanceId: "different",
    }).changed,
  ).toBe(false);
});

it("allows only the encounter GM to confirm the threat and rejects invented fields", () => {
  const state = createEncounterState("scene");
  const args = {
    adminId: "gm",
    participantUserIds: ["player"],
    state,
    event: breakEvent,
  };
  expect(() =>
    assertEncounterEventAuthorized({
      ...args,
      actorId: "gm",
      isAdministrator: true,
    }),
  ).not.toThrow();
  expect(() =>
    assertEncounterEventAuthorized({
      ...args,
      actorId: "player",
      isAdministrator: false,
    }),
  ).toThrow(/mestre/);
  expect(() =>
    assertEncounterEventAuthorized({
      ...args,
      actorId: "other-gm",
      isAdministrator: true,
    }),
  ).toThrow(/mestre/);
  expect(parseEncounterEvent({ event: breakEvent })).toEqual(breakEvent);
  expect(() =>
    parseEncounterEvent({ event: { ...breakEvent, attackRoll: 18 } }),
  ).toThrow();
});
