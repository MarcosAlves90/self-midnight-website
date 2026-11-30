import { EFFECTS } from "@/lib/powers/effects";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import type { EnhancedTraitCommand } from "./execute-enhanced-trait";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

export const activateProjectedDexterity: EnhancedTraitCommand = {
  type: "manage-enhanced-trait", participantId: "actor", powerId: "dexterity",
  operation: "activate", expectedVersion: 4,
};

export function enhancedAttackCapFixture(rangedAdvantage: number) {
  const { encounter, actor, holder, session } = disarmFixture();
  const effectId = "caracteristica-aumentada";
  actor.attributes = actor.attributes.map((row) => row.id === "DES" ? { ...row, value: 5 } : row);
  actor.advantages = [{ id: "ranged", advantageId: "ataque_a_distancia", ranks: rangedAdvantage }];
  actor.powers = [
    { id: "dexterity", name: "Destreza elevada", rank: 1,
      effects: EFFECTS.filter(({ id }) => id === effectId), modifiers: [], descriptors: [],
      effectOptions: { [effectId]: { ppCost: 2, selections: { DES: 1 } } } },
    { id: "blast", name: "Rajada 10", rank: 10, modifiers: [], descriptors: [],
      effects: EFFECTS.filter(({ id }) => id === "dano").map((effect) => ({ ...effect, range: "distancia" })) },
  ];
  const record: EncounterDocument = {
    id: encounter.id, adminId: "admin", participantUserIds: ["actor", "holder"], title: "Teste de NP",
    state: encounter, session, status: "active", version: 4, createdAt: new Date(0), updatedAt: new Date(0),
  };
  return { actor, holder, record, encounter, session };
}
