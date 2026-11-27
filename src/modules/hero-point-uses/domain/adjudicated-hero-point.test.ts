import { describe, expect, it, vi } from "vitest";
import {
  advanceSessionDurations,
  advanceSessionTurnDurations,
  applySessionEvent,
  createSessionState,
  endSessionScene,
} from "../../session-state";
import type { HeroPointAdjudication } from "../../session-state/domain/types";
import {
  decideHeroPointUse,
  requestHeroPointUse,
  type HeroPointDecisionInput,
} from "./adjudicated-hero-point";

const initial = () =>
  applySessionEvent(createSessionState(), {
    type: "register-participant",
    participantId: "hero",
    kind: "character",
  }).state;

function entry(
  use: HeroPointAdjudication["use"],
  fields: Partial<HeroPointAdjudication> = {},
): HeroPointAdjudication {
  return {
    id: `request-${use}`,
    participantId: "hero",
    requestedBy: "player",
    requestedAt: "2026-11-26T00:00:00Z",
    turnKey: "1:foe",
    use,
    description: "Proposal",
    ...fields,
  };
}

function decision(
  entry: HeroPointAdjudication,
  fields: Partial<HeroPointDecisionInput> = {},
): HeroPointDecisionInput {
  return {
    id: entry.id,
    actor: "master",
    now: "2026-11-26T00:01:00Z",
    approved: true,
    outcome: "Decision",
    confirmed: true,
    turnKey: entry.turnKey,
    ownTurnActive: false,
    ownedAdvantageIds: [],
    ...fields,
  };
}

function roller(...values: number[]) {
  let next = 0;
  return vi.fn(() => values[next++]!);
}

describe("adjudicated Hero Point uses", () => {
  it("leaves the balance untouched while pending and applies the accepted edit atomically once", () => {
    const use = entry("edit-scene");
    const state = initial();
    const pending = requestHeroPointUse(state, use);
    expect(pending.participants.hero.heroPoints).toBe(1);
    expect(requestHeroPointUse(pending, use)).toBe(pending);
    const accepted = decideHeroPointUse(
      pending,
      decision(use, { outcome: "The lab has a fire extinguisher." }),
      roller(),
    );
    expect(accepted.participants.hero.heroPoints).toBe(0);
    expect(accepted.heroPointAdjudications?.[0].decision).toMatchObject({
      approved: true,
      outcome: "The lab has a fire extinguisher.",
      decidedBy: "master",
    });
    expect(
      decideHeroPointUse(
        accepted,
        decision(use, { outcome: "The lab has a fire extinguisher." }),
        roller(),
      ),
    ).toBe(accepted);
    expect(state.heroPointAdjudications).toBeUndefined();
  });

  it("records a declined inspiration without charging, and blocks approval without the GM confirmation", () => {
    const use = entry("inspiration");
    const pending = requestHeroPointUse(initial(), use);
    expect(() =>
      decideHeroPointUse(
        pending,
        decision(use, { confirmed: false }),
        roller(),
      ),
    ).toThrow(/Confirme/);
    const refused = decideHeroPointUse(
      pending,
      decision(use, { approved: false, confirmed: false }),
      roller(),
    );
    expect(refused.participants.hero.heroPoints).toBe(1);
    expect(refused.heroPointAdjudications?.[0].decision?.approved).toBe(false);
  });

  it("rechecks the balance when multiple pending requests compete", () => {
    const edit = entry("edit-scene");
    const inspiration = entry("inspiration");
    const state = requestHeroPointUse(
      requestHeroPointUse(initial(), edit),
      inspiration,
    );
    const accepted = decideHeroPointUse(state, decision(edit), roller());
    expect(() =>
      decideHeroPointUse(accepted, decision(inspiration), roller()),
    ).toThrow(/Hero Point disponível/i);
    expect(accepted.heroPointAdjudications?.[1].decision).toBeUndefined();
  });

  it("rejects Fortune or already-owned Advantages and expires 1 temporary rank at the end of the next turn", () => {
    const use = entry("heroic-feat", { advantageId: "mira_aprimorada" });
    expect(() =>
      requestHeroPointUse(
        initial(),
        entry("heroic-feat", { advantageId: "sorte" }),
      ),
    ).toThrow(/Sorte/);
    const pending = requestHeroPointUse(initial(), use);
    expect(() =>
      decideHeroPointUse(
        pending,
        decision(use, { ownedAdvantageIds: ["mira_aprimorada"] }),
        roller(),
      ),
    ).toThrow(/já possui/);
    const granted = decideHeroPointUse(
      pending,
      decision(use, { ownTurnActive: true }),
      roller(),
    );
    expect(granted.heroPointAdjudications?.[0].decision?.feat).toMatchObject({
      rank: 1,
      turnsRemaining: 2,
    });
    const first = advanceSessionTurnDurations(granted, "hero");
    const others = advanceSessionDurations(
      advanceSessionTurnDurations(first, "opponent"),
    );
    expect(
      others.heroPointAdjudications?.[0].decision?.feat?.turnsRemaining,
    ).toBe(1);
    const expired = advanceSessionTurnDurations(others, "hero");
    expect(
      expired.heroPointAdjudications?.[0].decision?.feat?.turnsRemaining,
    ).toBe(0);
    expect(
      endSessionScene(granted).heroPointAdjudications?.[0].decision?.feat
        ?.turnsRemaining,
    ).toBe(0);
  });

  it("charges for a valid losing reaction but never rolls or charges after the reaction window", () => {
    const use = entry("instant-counter");
    const state = requestHeroPointUse(initial(), use);
    const rolls = roller(8, 13);
    const input = decision(use, { counterRank: 5, incomingRank: 7 });
    expect(() =>
      decideHeroPointUse(state, { ...input, turnKey: "1:hero" }, rolls),
    ).toThrow(/janela/);
    expect(rolls).not.toHaveBeenCalled();
    const reacted = decideHeroPointUse(state, input, rolls);
    expect(reacted.participants.hero.heroPoints).toBe(0);
    expect(reacted.heroPointAdjudications?.[0].decision?.counter).toMatchObject(
      {
        counterTotal: 13,
        incomingTotal: 20,
        succeeded: false,
      },
    );
    expect(decideHeroPointUse(reacted, input, rolls)).toBe(reacted);
    expect(rolls).toHaveBeenCalledTimes(2);
  });

  it("uses actual opposed tie rules and records the tie-break", () => {
    const use = entry("instant-counter");
    const state = requestHeroPointUse(initial(), use);
    const reacted = decideHeroPointUse(
      state,
      decision(use, { counterRank: 5, incomingRank: 5 }),
      roller(10, 10, 7),
    );
    expect(reacted.heroPointAdjudications?.[0].decision?.counter).toMatchObject(
      {
        succeeded: true,
        tieBreakD20: 7,
      },
    );
  });
});
