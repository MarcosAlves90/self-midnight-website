import { describe, expect, it } from "vitest";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { disarmCharacter, disarmFixture } from "./unarmed-disarm.test-fixture";
import { resolveEncounterAttackTradeoff } from "./resolve-encounter-attack-tradeoff";

describe("shield in the neutral attack tradeoff limit", () => {
  it("counts an intact shield but not an unusable, over-PL or unverified bonus", () => {
    const { encounter } = disarmFixture();
    const actorId = "actor";
    const assetId = "shield";
    const base = applySessionEvent(createSessionState(), {
      type: "register-participant",
      participantId: actorId,
      kind: "character",
      equipmentBudgetVerified: true,
      equipmentAssets: [
        {
          id: assetId,
          name: "Escudo de treino",
          kind: "equipment",
          pointCost: 4,
          profile: { kind: "armor", category: "shield", activeDefenseBonus: 2 },
        },
      ],
    }).state;
    const readied = applySessionEvent(base, {
      type: "adjudicate-session-equipment",
      mode: "ready",
      participantId: actorId,
      assetId,
    }).state;
    const damaged = applySessionEvent(readied, {
      type: "damage-equipment",
      participantId: actorId,
      assetId,
      mode: "feature-loss",
      source: "gm-adjudication",
    }).state;
    const sheet = disarmCharacter(actorId, 0, 0);
    const use = (session: typeof base, character = sheet) =>
      resolveEncounterAttackTradeoff(encounter, session, actorId, character, {
        choice: { maneuver: "all-out", amount: 2 },
        attackBonus: 2,
        effectRank: 2,
      });
    expect(use(readied).attackModifier?.value).toBe(2);
    expect(() => use(base)).toThrow(/limite/);
    expect(() => use(damaged)).toThrow(/limite/);
    expect(() =>
      use(readied, {
        ...sheet,
        status: { ...sheet.status, powerLevel: 1 },
        defenses: { ...sheet.defenses!, resistencia: 1 },
      }),
    ).toThrow(/limite/);
    const incomplete = { ...sheet, powers: undefined };
    const attempt = () =>
      resolveEncounterAttackTradeoff(encounter, readied, actorId, incomplete, {
        choice: { maneuver: "all-out", amount: 2 },
        attackBonus: 2,
        effectRank: 2,
      });
    expect(attempt).toThrow(/limite/);
  });
});
