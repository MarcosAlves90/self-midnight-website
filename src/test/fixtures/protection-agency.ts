import { disarmFixture } from "@/modules/encounter-session-state/application/unarmed-disarm.test-fixture";
import type { ManageProtectionCommand } from "@/modules/power-uses/domain/maintained-protection";
import { applySessionEvent } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export const protectionAgencyConditions = ["compelido", "controlado"] as const;
export const protectionAgencyOperations = ["activate", "maintain", "end"] as const;
export const protectionAgencyCases = protectionAgencyConditions.flatMap(
  (conditionId) => protectionAgencyOperations.map(
    (operation) => ({ conditionId, operation }),
  ),
);

export function protectionAgencyFixture(
  conditionId: (typeof protectionAgencyConditions)[number],
  operation: ManageProtectionCommand["operation"],
): { document: EncounterDocument; event: ManageProtectionCommand } {
  const { encounter: state, session: seed } = disarmFixture();
  const participantId = "actor";
  const powerId = "field";
  const session = applySessionEvent({
    ...seed,
    participants: {
      ...seed.participants,
      [participantId]: {
        ...seed.participants[participantId]!,
        protectionEffects: [{
          powerId, label: "Campo", duration: "sustentado",
          rank: 4, impervious: 0, status: operation === "activate" ? "inactive" : "active",
        }],
      },
    },
  }, {
    type: "apply-condition",
    condition: {
      id: "imposed", participantId, conditionId, label: conditionId, components: ["condition"],
      source: "power:agency",
    },
  }).state;
  return {
    document: {
      id: state.id, title: "Proteção", state, session, status: "active",
      version: 7, adminId: "gm", participantUserIds: ["actor", "holder"],
      createdAt: new Date(0), updatedAt: new Date(0),
    },
    event: { type: "manage-protection", participantId, powerId, operation, round: state.round, requestId: "protection-choice" },
  };
}
