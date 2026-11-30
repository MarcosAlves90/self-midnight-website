import { describe, expect, it, vi } from "vitest";
import { disarmFixture } from "./unarmed-disarm.test-fixture";
import { executeMeditativeTrance, type MeditativeTranceCommand } from "./execute-meditative-trance";
import { applySessionEvent, getSessionActionRestriction, getSessionAwareness } from "@/modules/session-state";
import { getMeditativeTrance } from "@/modules/session-state/domain/meditative-trance";

const enter = {
  type: "meditative-trance", expectedVersion: 3, participantId: "actor",
  operation: "enter", uninterruptedSeconds: 60,
} as const satisfies MeditativeTranceCommand;
const advantage = { id: "trance-rank", advantageId: "transe", ranks: 1 };

describe("Meditative Trance (Deluxe p. 140)", () => {
  it("enters on DC 15 without losing awareness, and exits even outside the actor's turn", () => {
    const f = disarmFixture();
    const actor = { ...f.actor, advantages: [advantage] };
    const started = executeMeditativeTrance(f.encounter, f.session, enter, actor, undefined, () => 18);
    expect(started.encounter.lastMeditativeTrance).toMatchObject({ outcome: "entered", total: 18 });
    expect(getSessionAwareness(started.session, "actor")).toBe("aware");
    expect(getSessionActionRestriction(started.session, "actor")).toBe("stunned");
    expect(getMeditativeTrance(started.session, "actor")).toMatchObject({ tranceAwarenessDc: 18 });
    const left = executeMeditativeTrance({ ...started.encounter, activeParticipantId: "holder" },
      started.session, { type: "meditative-trance", operation: "leave", expectedVersion: 4, participantId: "actor" },
      actor, undefined, vi.fn());
    expect(left.encounter.lastMeditativeTrance?.outcome).toBe("left");
    expect(getSessionActionRestriction(left.session, "actor")).toBe("none");
  });

  it("uses original Awareness total as Perception DC, never mutating the target", () => {
    const f = disarmFixture();
    const actor = { ...f.actor, advantages: [advantage] };
    const started = executeMeditativeTrance(f.encounter, f.session, enter, actor, undefined, () => 17);
    const command = { type: "meditative-trance", operation: "assess", expectedVersion: 4,
      participantId: "actor", observerId: "holder" } as const;
    const failed = executeMeditativeTrance(started.encounter, started.session, command, actor, f.holder, () => 16);
    expect(failed.encounter.lastMeditativeTrance).toMatchObject({ outcome: "not-detected", difficulty: 17 });
    const success = executeMeditativeTrance(started.encounter, started.session, command, actor, f.holder, () => 17);
    expect(success.encounter.lastMeditativeTrance).toMatchObject({ outcome: "detected", difficulty: 17 });
    expect(failed.session).toBe(started.session);
    expect(success.session).toBe(started.session);
  });

  it("requires actual advantage and confirms a full minute; has no effect on ordinary failure", () => {
    const f = disarmFixture();
    const actor = { ...f.actor, advantages: [advantage] };
    const roll = vi.fn(() => 10);
    expect(() => executeMeditativeTrance(f.encounter, f.session, enter, f.actor, undefined, roll)).toThrow(/vantagem/);
    expect(() => executeMeditativeTrance(f.encounter, f.session, { ...enter, uninterruptedSeconds: 59 }, actor, undefined, roll)).toThrow(/minuto/);
    expect(() => executeMeditativeTrance(f.encounter, f.session, enter, { ...actor, userId: "other" }, undefined, roll)).toThrow(/vinculada/);
    expect(roll).not.toHaveBeenCalled();
    const failed = executeMeditativeTrance(f.encounter, f.session, enter, actor, undefined, roll);
    expect(failed.encounter.lastMeditativeTrance?.outcome).toBe("failed");
    expect(failed.session).toBe(f.session);
  });

  it("uses the actual total after a natural 20 and never confuses Entranced with Meditative Trance", () => {
    const f = disarmFixture();
    const actor = { ...f.actor, advantages: [advantage], attributes: f.actor.attributes.map((attribute) =>
      attribute.id === "PRO" ? { ...attribute, value: -5 } : attribute) };
    const impaired = applySessionEvent(f.session, { type: "apply-condition", condition: {
      id: "impaired-1", conditionId: "impaired", participantId: "actor", label: "Prejudicado", components: ["condition"],
    }}).state;
    const result = executeMeditativeTrance(f.encounter, impaired, enter, actor, undefined, () => 20);
    expect(getMeditativeTrance(result.session, "actor")?.tranceAwarenessDc).toBe(13);
    const entranced = applySessionEvent(f.session, { type: "apply-condition", condition: {
      id: "fascinate:1", conditionId: "transe", participantId: "actor", label: "Enlevado", components: ["condition"],
    }}).state;
    expect(getMeditativeTrance(entranced, "actor")).toBeUndefined();
  });
});
