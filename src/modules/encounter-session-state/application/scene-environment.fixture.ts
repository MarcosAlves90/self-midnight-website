import { EFFECTS } from "@/lib/powers/effects";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import type { SceneEnvironmentCommand } from "./execute-scene-environment";
import { disarmFixture } from "./unarmed-disarm.test-fixture";

export const activateEnvironmentCommand: SceneEnvironmentCommand = {
  type: "manage-scene-environment", participantId: "actor", powerId: "weather", expectedVersion: 4, operation: "activate",
};

export function sceneEnvironmentFixture() {
  const { actor, session, encounter: state } = disarmFixture();
  actor.powers = [{ id: "weather", name: "Campo de vento", rank: 1, descriptors: [], modifiers: [],
    effects: EFFECTS.filter((effect) => effect.id === "ambiente"),
    effectOptions: { ambiente: { sceneEnvironmentMode: "impeded-movement", ppCost: 2 } } }];
  const record: EncounterDocument = {
    id: state.id, adminId: "gm", title: "Treino", status: "active", participantUserIds: ["actor", "holder"],
    version: 4, state, session, createdAt: new Date(0), updatedAt: new Date(0),
  };
  return { actor, record };
}
