import { expect, it } from "vitest";
import { EFFECTS } from "@/lib/powers/effects";
import { applySessionEvent } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { executeSensoryContact } from "./execute-sensory-contact";
import { getSensoryReceiptView } from "./sensory-private-receipt";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

const send = {
  kind: "communicate", actorId: "actor", powerId: "contact", expectedVersion: 4,
  targetId: "holder", accepts: true, sharedLanguage: false, channel: "clear", message: "no cais",
} as const;

function fixture() {
  const { actor, holder, encounter, session } = disarmFixture();
  const common = { rank: 1, modifiers: [], descriptors: [] };
  actor.powers = [{ ...common, id: "contact", name: "Rádio", effects: EFFECTS.filter(({ id }) => id === "comunicacao"),
    effectOptions: { comunicacao: { encounterSensoryScope: "radio" } } }];
  holder.powers = [{ ...common, id: "receiver", name: "Receptor", effects: EFFECTS.filter(({ id }) => id === "sentidos"),
    effectOptions: { sentidos: { selections: { radio: 1 } } } },
    { ...common, id: "parse", name: "Compreender idiomas", effects: EFFECTS.filter(({ id }) => id === "compreender"),
      effectOptions: { compreender: { selections: { idiomas: 1 }, encounterSensoryScope: "understand-language" } } }];
  const current: EncounterDocument & { session: typeof session } = {
    id: encounter.id, status: "active", version: 4, adminId: "gm", title: "Teste",
    participantUserIds: ["actor", "holder", "spectator"], state: encounter,
    session, createdAt: new Date(0), updatedAt: new Date(0),
  };
  return { actor, holder, current };
}

it("delivers one accepted message to the bought radio receiver and verifies comprehension by direction", () => {
  const { current, actor, holder } = fixture();
  const result = executeSensoryContact(current, send, actor, holder);
  expect(result.state.actionsByParticipant.actor).toEqual(current.state.actionsByParticipant.actor);
  expect(JSON.stringify(result.state)).not.toContain("no cais");
  expect(getSensoryReceiptView(current, "holder", result.receipt)?.outcome)
    .toEqual({ kind: "communication", text: "no cais" });
  expect(getSensoryReceiptView(current, "spectator", result.receipt)).toBeUndefined();
});

it("declines stale versions, guessed character bindings, blocked receivers and unknown context", () => {
  const { current, actor, holder } = fixture();
  expect(() => executeSensoryContact(current, { ...send, expectedVersion: 3 }, actor, holder)).toThrow(/mudou/);
  expect(() => executeSensoryContact(current, send, actor, { ...holder, userId: "someone" })).toThrow(/ficha/);
  expect(() => executeSensoryContact(current, send, actor, { ...holder, powers: holder.powers.slice(1) })).toThrow(/conexão/);
  expect(() => executeSensoryContact(current, { ...send, accepts: false }, actor, holder)).toThrow(/conexão/);
  expect(() => executeSensoryContact(current, { ...send, channel: "unknown" }, actor, holder)).toThrow(/Confirme/);
});

it("cannot silently deliver to someone asleep, even with a tuned receiver", () => {
  const { current, actor, holder } = fixture();
  current.session = applySessionEvent(current.session, {
    type: "apply-condition", condition: { id: "sleep", participantId: "holder",
      conditionId: "adormecido", label: "Dormindo", components: ["condition"] },
  }).state;
  expect(() => executeSensoryContact(current, send, actor, holder)).toThrow(/conexão/);
});

it("interprets an authorized passive effect without spending a player's turn or inventing the words", () => {
  const { current, holder } = fixture();
  const command = { kind: "interpret", actorId: "holder", powerId: "parse", expectedVersion: 4,
    languageDirection: "understanding", subjectHasLanguage: true } as const;
  const result = executeSensoryContact(current, command, holder);
  expect(result.state).toBe(current.state);
  expect(result.receipt.outcome).toEqual({ kind: "comprehend", interpretable: true });
  expect(executeSensoryContact(current, { ...command, languageDirection: "speaking" }, holder).receipt.outcome)
    .toEqual({ kind: "comprehend", interpretable: false });
});
