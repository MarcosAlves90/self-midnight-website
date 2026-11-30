import { describe, expect, it } from "vitest";
import { applyEncounterEvent, createEncounterState } from "@/modules/encounter-state";
import { advanceEncounterTurn } from "@/modules/encounter-session-state/domain/advance-encounter-turn";
import { applySessionEvent, createSessionState, type SessionEvent } from "../index";

const extraordinary = {
  type: "use-extraordinary-effort", participantId: "hero",
  turnKey: "1:hero", benefits: ["action", "action"],
} as const;

function fixture(conditionId?: string) {
  let session = applySessionEvent(createSessionState(), {
    type: "register-participant", kind: "character", participantId: "hero",
  }).state;
  if (conditionId) session = applySessionEvent(session, {
    type: "apply-condition", condition: {
      id: "already", participantId: "hero", conditionId, label: conditionId,
      components: ["condition"],
    },
  }).state;
  let encounter = createEncounterState("extraordinary");
  encounter = applyEncounterEvent(encounter, {
    type: "add-participant", participant: { id: "hero", label: "Hero", initiative: 10 },
  }).state;
  encounter = applyEncounterEvent(encounter, { type: "start-encounter" }).state;
  return { encounter, session };
}

describe("Extraordinary Effort fatigue reservation", () => {
  it("schedules exactly two fatigue steps, sharing the normal once-per-turn limit", () => {
    const { session } = fixture();
    const declared = applySessionEvent(session, extraordinary).state;
    expect(declared.participants.hero.extraEffort.pendingFatigue).toBe(2);
    expect(declared.participants.hero.conditions).toEqual([]);
    expect(() => applySessionEvent(declared, extraordinary)).toThrow(/already used/);
    expect(() => applySessionEvent(declared, {
      type: "use-extra-effort", participantId: "hero", turnKey: "1:hero", benefit: "action",
    })).toThrow(/already used/);
  });

  it.each([["normal", "exausto"], ["fatigado", "incapacitado"]] as const)(
    "settles both levels at the start of the next own turn when %s",
    (before, after) => {
      const { encounter, session } = fixture(before === "normal" ? undefined : before);
      const spent = applySessionEvent(session, extraordinary).state;
      const next = advanceEncounterTurn(encounter, spent);
      expect(next.session.participants.hero.extraEffort.pendingFatigue).toBe(0);
      expect(next.session.participants.hero.conditions.map(({ conditionId }) => conditionId)).toContain(after);
    },
  );

  it("one Hero Point offsets just one step, without refunding the effort slot", () => {
    const { encounter, session } = fixture();
    const spent = applySessionEvent(session, extraordinary).state;
    const next = advanceEncounterTurn(encounter, spent, { recoverPendingExtraEffortFatigue: true });
    expect(next.session.participants.hero.heroPoints).toBe(session.participants.hero.heroPoints - 1);
    expect(next.session.participants.hero.conditions.map(({ conditionId }) => conditionId)).toEqual(["fatigado"]);
    expect(next.session.participants.hero.extraEffort.pendingFatigue).toBe(0);
  });

  it("rejects exhausted users and invalid benefit counts", () => {
    expect(() => applySessionEvent(fixture("exausto").session, extraordinary)).toThrow(/exausto/);
    expect(() => applySessionEvent(fixture().session, { ...extraordinary, benefits: ["action"] } as unknown as SessionEvent))
      .toThrow(/dois benefícios/);
  });
});
