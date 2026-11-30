import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { resolveAttack } from "@/modules/combat-resolution";
import { applyPreparedDeflect, clearDeflectForIncomingTurn, executeDeflect, type DeflectCommand } from "./execute-deflect";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const power = { id: "deflect", name: "Deflexão", rank: 5, effects: EFFECTS.filter(({ id }) => id === "deflexao"),
  modifiers: [], descriptors: [] };
const command: DeflectCommand = { type: "prepare-deflect", participantId: "actor", powerId: "deflect", targetId: "holder", expectedVersion: 2 };
const ordinary = { kind: "defesa" as const, label: "Esquiva", value: 11 };

it("pays standard once, adds an opposed Dodge/Parry defense and expires before the deflector's next turn", () => {
  const { encounter, actor, holder, session } = disarmFixture();
  const armed = executeDeflect(encounter, session, 2, command, { ...actor, powers: [power] });
  expect(armed.encounter.actionsByParticipant.actor.standard).toBe(0);
  const selected = applyPreparedDeflect(armed.encounter, armed.session, "holder", holder, ordinary);
  expect(selected.defendCheck).toEqual({ rank: 5, improved: false });
  const attack = resolveAttack({ attackerId: "actor", targetId: "holder", effectId: "dano", targetDefense: selected, modifiers: [] }, (() => {
    const rolls = [3, 17]; return () => rolls.shift()!;
  })());
  expect(attack.opposedDefense).toMatchObject({ adjustedD20: 13, total: 18 });
  expect(attack.outcome).toBe("miss");
  expect(applyPreparedDeflect(armed.encounter, clearDeflectForIncomingTurn(armed.session, "actor"), "holder", holder, ordinary)).toBe(ordinary);
  expect(armed.encounter.actionsByParticipant.holder).toEqual(encounter.actionsByParticipant.holder);
});

it("rechecks range and blocks an untrusted source or target", () => {
  const { encounter, actor, holder, session } = disarmFixture();
  const sheet = { ...actor, powers: [power] };
  const far = applyEncounterEvent(encounter, { type: "set-position", participantId: "holder", position: { x: 450, y: 0 } }).state;
  const armed = executeDeflect(far, session, 2, command, sheet);
  expect(applyPreparedDeflect(armed.encounter, armed.session, "holder", holder, { ...ordinary, value: 10 }).defendCheck?.rank).toBe(0);
  const outside = applyEncounterEvent(armed.encounter, { type: "set-position", participantId: "holder", position: { x: 501, y: 0 } }).state;
  expect(applyPreparedDeflect(outside, armed.session, "holder", holder, ordinary)).toBe(ordinary);
  expect(() => executeDeflect(outside, session, 2, command, sheet)).toThrow(/alcance/);
  expect(() => executeDeflect(encounter, session, 2, { ...command, targetId: "object" }, sheet)).toThrow(/válido/);
  expect(() => executeDeflect(encounter, session, 2, command, actor)).toThrow(/indisponível/);
});
