import { expect, it } from "vitest";
import { getActiveDefenseCondition } from "@/modules/character-defense/domain/project-character-defenses";
import { applySessionEvent, createSessionState } from "./session-state";
import { getSessionAwareness } from "./session-awareness";
import { getSessionMovementRestriction } from "./session-movement-restriction";
import { isSessionSenseUnavailable } from "./session-sense-availability";

function condition(base: ReturnType<typeof createSessionState>, id: string, conditionId: string, label = "Apontamento") {
  return applySessionEvent(base, { type: "apply-condition", condition: {
    id, participantId: "hero", conditionId, label, components: ["visual"],
  } }).state;
}
function scene() {
  return applySessionEvent(createSessionState(), { type: "register-participant", participantId: "hero", kind: "character" }).state;
}

it("combines canonical Blind with Hindered and Vulnerable, not global Unaware", () => {
  const state = condition(scene(), "blind-1", "blind");
  expect(getSessionAwareness(state, "hero")).toBe("aware");
  expect(isSessionSenseUnavailable(state, "hero", "visual")).toBe(true);
  expect(isSessionSenseUnavailable(state, "hero", "auditory")).toBe(false);
  expect(getActiveDefenseCondition(state, "hero")).toBe("vulneravel");
  expect(getSessionMovementRestriction(state, "hero")).toBe("hindered");
  const bound = condition(state, "bound-1", "bound");
  expect(getActiveDefenseCondition(bound, "hero")).toBe("indefeso");
  expect(getSessionMovementRestriction(bound, "hero")).toBe("immobile");
});

it("preserves other sources when one scoped sense condition ends", () => {
  let state = condition(condition(condition(scene(), "blind-1", "blind"),
    "partial-1", "visually-unaware"), "deaf-1", "deaf");
  state = applySessionEvent(state, { type: "remove-condition", participantId: "hero", conditionInstanceId: "blind-1" }).state;
  expect(isSessionSenseUnavailable(state, "hero", "visual")).toBe(true);
  expect(isSessionSenseUnavailable(state, "hero", "auditory")).toBe(true);
  expect(isSessionSenseUnavailable(state, "hero", "mental")).toBe(false);
  expect(getActiveDefenseCondition(state, "hero")).toBe("normal");
  expect(getSessionMovementRestriction(state, "hero")).toBe("normal");
});

it("never applies a condition from a translated label, free-form component or a scoped check penalty", () => {
  const fake = condition(condition(scene(), "custom", "note", "Cego, surdo e inconsciente"),
    "disabled", "perception-disabled");
  expect(isSessionSenseUnavailable(fake, "hero", "visual")).toBe(false);
  expect(isSessionSenseUnavailable(fake, "hero", "auditory")).toBe(false);
  const unaware = condition(fake, "unconscious-1", "inconsciente");
  expect(isSessionSenseUnavailable(unaware, "hero", "mental")).toBe(true);
});

it("treats the exact stored Desatento ID as global Unaware, not an annotation named Desatento", () => {
  const annotation = condition(scene(), "note", "my-story-note", "Desatento");
  expect(getSessionAwareness(annotation, "hero")).toBe("aware");
  const unaware = condition(annotation, "affliction", "desatento");
  expect(getSessionAwareness(unaware, "hero")).toBe("unaware");
  expect(isSessionSenseUnavailable(unaware, "hero", "radio")).toBe(true);
});

it("keeps Paralyzed Defenseless and immobile without incorrectly removing unrelated senses", () => {
  const paralyzed = condition(scene(), "paralyzed", "paralisado");
  expect(getSessionMovementRestriction(paralyzed, "hero")).toBe("immobile");
  expect(getActiveDefenseCondition(paralyzed, "hero")).toBe("indefeso");
  expect(getSessionAwareness(paralyzed, "hero")).toBe("aware");
  expect(isSessionSenseUnavailable(paralyzed, "hero", "mental")).toBe(false);
});

it.each(["moribundo", "morto", "dead"] as const)("keeps %s Defenseless and unaware", (conditionId) => {
  const dyingOrDead = condition(scene(), "from-damage", conditionId);
  expect(getActiveDefenseCondition(dyingOrDead, "hero")).toBe("indefeso");
  expect(getSessionAwareness(dyingOrDead, "hero")).toBe("unaware");
});
