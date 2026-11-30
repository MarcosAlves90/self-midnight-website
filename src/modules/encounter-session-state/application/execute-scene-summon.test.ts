import { applySessionEvent } from "@/modules/session-state";
import { confirmRetiredSummonRecovery, reconcileSceneSummons } from "./scene-summon-lifecycle";
import { expect, it, vi } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import type { Campaign } from "@/modules/campaigns";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { createNpcTemplate } from "@/modules/gm-prep/prep";
import { disarmCharacter, disarmFixture } from "./unarmed-disarm.test-fixture";
import { findClosestSummonPosition, managePresentSceneSummon, startSceneSummon } from "./execute-scene-summon";

function fixture() {
  const { actor: caster, encounter: state, session } = disarmFixture();
  const templateSheet = { ...disarmCharacter("clockwork", 2, 0), userId: "gm", status: { powerLevel: 3, extraPoints: 0 } };
  const campaign: Campaign = { id: "campaign", name: "Campanha", ownerUserId: "gm",
    members: [{ userId: "gm", role: "administrator", characterIds: [templateSheet.id], joinedAt: new Date(0) }],
    version: 1, createdAt: new Date(0), updatedAt: new Date(0), invitations: [], vehicleAssetIds: [] };
  const template = createNpcTemplate(campaign, "gm", {
    sheetId: templateSheet.id, role: "minion", animalMinion: false, estimatedPowerLevel: 3, context: "Treino",
  }, templateSheet);
  caster.powers = [{ id: "summon", name: "Invocar autômato", rank: 3, modifiers: [], descriptors: [],
    effects: EFFECTS.filter(({ id }) => id === "invocar"), effectOptions: { invocar: { summonTemplateId: templateSheet.id } } }];
  return { state, session, caster, templateSheet, template, campaign, casterId: "actor", powerId: "summon",
    expectedVersion: 4, currentVersion: 4, gmId: "gm", roll: vi.fn(() => 15) };
}

it("spawns a campaign-linked minion at the nearest open position, pays standard and rolls one initiative", () => {
  const input = fixture();
  const result = startSceneSummon(input);
  const token = result.source.token;
  expect(result.state.activeParticipantId).toBe("actor");
  expect(result.state.actionsByParticipant.actor.standard).toBe(0);
  expect(result.state.actionsByParticipant[token]).toEqual({ standard: 0, move: 0, free: 0 });
  expect(result.state.participants[token]).toMatchObject({ userId: "gm", characterId: input.templateSheet.id,
    npcCampaignId: input.campaign.id, initiative: 15, position: { x: 0, y: -5 } });
  expect(result.state.minionParticipantIds).toContain(token);
  expect(result.session.participants[token].conditions).toMatchObject([{ conditionId: "tonto" }]);
  expect(result.session.participants[token].heroPoints).toBe(0);
  expect(input.roll).toHaveBeenCalledTimes(1);
  expect(applyEncounterEvent(result.state, { type: "advance-turn" }, result.session).state.activeParticipantId).toBe("holder");
  expect(input.state.participants[token]).toBeUndefined();
});

it("won't roll or spend for a different template, stale version or existing sheet representation", () => {
  const input = fixture();
  expect(() => startSceneSummon({ ...input, gmId: "other" })).toThrow(/modelo/);
  expect(() => startSceneSummon({ ...input, expectedVersion: 5 })).toThrow(/ficha/);
  const already = { ...input.state, participants: { ...input.state.participants,
    holder: { ...input.state.participants.holder, userId: "gm", characterId: input.templateSheet.id },
  } };
  expect(() => startSceneSummon({ ...input, state: already })).toThrow(/já tem um participante/);
  expect(input.roll).not.toHaveBeenCalled();
  expect(input.state.actionsByParticipant.actor.standard).toBe(1);
});

it("does not place a summoned token on an occupied space", () => {
  const { state } = fixture();
  const occupied = { ...state, participants: { ...state.participants,
    holder: { ...state.participants.holder, position: { x: 0, y: -5 } },
  } };
  expect(findClosestSummonPosition(occupied, { x: 0, y: 0 })).toEqual({ x: 5, y: 0 });
});


it("charges the caster a move action for an order without granting the minion a premature turn", () => {
  const input = fixture();
  const spawned = startSceneSummon(input);
  const ordered = managePresentSceneSummon({ ...input, state: spawned.state, session: spawned.session,
    action: { kind: "order", task: "defend" } });
  expect(ordered.actionsByParticipant.actor.move).toBe(0);
  expect(ordered.sceneSummons?.[0]?.order).toBe("defend");
  expect(ordered.actionsByParticipant[spawned.source.token].standard).toBe(0);
  expect(() => managePresentSceneSummon({ ...input, state: ordered, session: spawned.session,
    action: { kind: "order", task: "move" } })).toThrow();
});

it("retires unmaintained minions and reuses their initiative and damage without minting a new sheet", () => {
  const input = fixture();
  const minted = startSceneSummon(input);
  const token = minted.source.token;
  const bruised = { ...minted.session, participants: { ...minted.session.participants,
    [token]: { ...minted.session.participants[token], damage: 2 },
  } };
  const faded = reconcileSceneSummons({ ...minted.state, round: 2 }, bruised, { participantId: "actor", round: 2 });
  expect(faded.encounter.participants[token]).toBeUndefined();
  expect(faded.encounter.initiativeOrder).not.toContain(token);
  expect(faded.session.participants[token]).toBeUndefined();
  expect(faded.encounter.retiredSceneSummons?.[0]).toMatchObject({ token, initiative: 15, damage: 2, canReturn: true });
  const ready = { ...faded.encounter, actionsByParticipant: { ...faded.encounter.actionsByParticipant,
    actor: { standard: 1 as const, move: 1 as const, free: 1 as const },
  } };
  const same = startSceneSummon({ ...input, state: ready, session: faded.session });
  expect(same.source.token).toBe(token);
  expect(same.session.participants[token].damage).toBe(2);
  expect(input.roll).toHaveBeenCalledTimes(1);
});

it("blocks incapacitated minions until the GM can confirm actual recovery", () => {
  const input = fixture();
  const minted = startSceneSummon(input);
  const token = minted.source.token;
  const incapacitated = applySessionEvent(minted.session, { type: "apply-condition", condition: {
    id: "incap", participantId: token, conditionId: "incapacitado", label: "Incapacitado", components: ["condition"],
  } }).state;
  const retired = reconcileSceneSummons(minted.state, incapacitated);
  expect(retired.encounter.retiredSceneSummons?.[0]?.canReturn).toBe(false);
  expect(() => startSceneSummon({ ...input, state: retired.encounter, session: retired.session })).toThrow(/recuperado/);
  expect(() => confirmRetiredSummonRecovery(retired.encounter, token, false)).toThrow();
  expect(confirmRetiredSummonRecovery(retired.encounter, token, true).retiredSceneSummons?.[0])
    .toMatchObject({ canReturn: true, damage: 0, fatigue: 0 });
});

it.each(["incapacitated", "dead", "injured"] as const)(
  "does not let a second purchased source refresh the same retired template (%s)",
  (status) => {
    const input = fixture();
    const other = { ...input.caster.powers[0], id: "other-summon" };
    const caster = { ...input.caster, powers: [...input.caster.powers, other] };
    const first = startSceneSummon({ ...input, caster });
    const token = first.source.token;
    let session = { ...first.session, participants: { ...first.session.participants,
      [token]: { ...first.session.participants[token], damage: 2, fatigue: 1 } } };
    if (status !== "injured") session = applySessionEvent(session, { type: "apply-condition", condition: {
      id: "minion-end", participantId: token, conditionId: status, label: status, components: ["condition"],
    } }).state;
    const ended = reconcileSceneSummons({ ...first.state, round: 2 }, session, { participantId: "actor", round: 2 });
    expect(ended.encounter.retiredSceneSummons).toMatchObject([{
      token, damage: 2, fatigue: 1, initiative: 15, canReturn: status === "injured",
      ...(status === "dead" ? { permanentlyUnavailable: true } : {}),
    }]);
    const ready = { ...ended.encounter, actionsByParticipant: { ...ended.encounter.actionsByParticipant,
      actor: { standard: 1 as const, move: 1 as const, free: 1 as const } } };
    expect(() => startSceneSummon({ ...input, caster, state: ready, session: ended.session, powerId: other.id })).toThrow(/outra fonte/);
    expect(input.roll).toHaveBeenCalledTimes(1);
    expect(ready.actionsByParticipant.actor.standard).toBe(1);
    expect(ready.retiredSceneSummons).toHaveLength(1);
  },
);
