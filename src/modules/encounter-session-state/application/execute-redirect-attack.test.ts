import { grantEncounterSetUpFeints } from "@/modules/encounter-state/domain/feint-maneuver";
import { expect, it, vi } from "vitest";
import { applySessionEvent } from "@/modules/session-state";
import { disarmFixture, disarmCharacter } from "./unarmed-disarm.test-fixture";
import { executeRedirectAttack, listRedirectTargetIds } from "./execute-redirect-attack";
import type { EncounterState } from "@/modules/encounter-state";

function fixture() {
  const setup = disarmFixture();
  const victim = disarmCharacter("third", 0, 0);
  const encounter: EncounterState = {
    ...setup.encounter,
    participants: { ...setup.encounter.participants,
      third: { id: "third", userId: "third", characterId: victim.id, label: "Terceiro", initiative: 1,
        position: { x: 5, y: 5 } },
    },
    redirectAttackWindow: { attackerId: "actor", tricksterId: "holder", round: 1, allowedVersion: 4,
      damageRank: 5, attackModifier: 6, criticalThreatMinimum: 20, penetratingRank: 0, incurable: false,
      powerId: "test-damage", range: { range: "ranged", rank: 5 }, descriptors: [],
    },
  };
  const guide = { ...setup.holder, advantages: [{ id: "redirect", advantageId: "redirecionar", ranks: 1 }] };
  const session = applySessionEvent(setup.session, { type: "register-participant", participantId: "third", kind: "character" }).state;
  return { encounter, session, guide, victim };
}
const command = { tricksterId: "holder", targetId: "third", expectedVersion: 4 };

it("rerolls only against the exact eligible new target, uses the frozen attack and spends no turn action", () => {
  const { encounter, session, guide, victim } = fixture();
  expect(listRedirectTargetIds(encounter, session, "holder", 4)).toEqual(["third"]);
  const dice = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(8);
  const result = executeRedirectAttack(encounter, session, command, guide, victim, dice);
  expect(result.encounter.lastRedirect).toMatchObject({ targetId: "third", outcome: "hit", attackTotal: 16 });
  expect(result.encounter.actionsByParticipant).toEqual(encounter.actionsByParticipant);
  expect(result.encounter.redirectAttackWindow).toBeUndefined();
  expect(result.session.participants.third.temporaryModifiers.map(({ value }) => value)).toContain(-1);
  expect(result.session.participants.holder).toBe(session.participants.holder);
  expect(() => executeRedirectAttack(result.encounter, result.session, command, guide, victim, dice)).toThrow(/recente/);
  expect(dice).toHaveBeenCalledTimes(2);
});

it("forbids stale, outside-range, nonadjacent, foreign or self targets without any die", () => {
  const { encounter, session, guide, victim } = fixture();
  const dice = vi.fn();
  const execute = (state: EncounterState, patch: Partial<typeof command> = {}) =>
    executeRedirectAttack(state, session, { ...command, ...patch }, guide, victim, dice);
  expect(() => execute(encounter, { expectedVersion: 5 })).toThrow(/recente/);
  expect(() => execute(encounter, { targetId: "actor" })).toThrow(/adjacente/);
  const tooShort = { ...encounter, redirectAttackWindow: {
    ...encounter.redirectAttackWindow!, range: { range: "close" as const, rank: 5 },
  } };
  expect(() => execute(tooShort)).toThrow(/alcance/);
  expect(() => executeRedirectAttack(encounter, session, command, { ...guide, userId: "someone" }, victim, dice))
    .toThrow(/vinculadas/);
  expect(dice).not.toHaveBeenCalled();
});

it("qualifies only the original attacker's directional Set-up and does not spend the trickster's grant", () => {
  const { encounter, session, guide, victim } = fixture();
  const target = { ...victim, defenses: { esquiva: 8, aparar: 0, fortitude: 0, resistencia: 0, vontade: 0 } };
  const state = grantEncounterSetUpFeints(encounter, "object", "third", ["actor", "holder"], 2);
  // 9 + the frozen 6 misses DC 18 but hits the vulnerable target at DC 14.
  const dice = vi.fn().mockReturnValueOnce(9).mockReturnValueOnce(19);
  const result = executeRedirectAttack(state, session, command, guide, target, dice);
  expect(result.encounter.lastRedirect).toMatchObject({ outcome: "hit", attackTotal: 15 });
  expect(result.encounter.setUpFeints).toMatchObject([{ beneficiaryId: "holder", targetId: "third" }]);
  const miss = executeRedirectAttack(state, session, command, guide, target, () => 1);
  expect(miss.encounter.lastRedirect?.outcome).toBe("miss");
  expect(miss.encounter.setUpFeints).toMatchObject([{ beneficiaryId: "holder", targetId: "third" }]);
});
