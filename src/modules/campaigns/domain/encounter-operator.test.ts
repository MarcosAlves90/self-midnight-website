import { describe, expect, it } from "vitest";
import { assignEncounterVehicleOperator } from "./encounter-operator";

describe("encounter vehicle operator", () => {
  const campaignMemberIds = ["alice", "bob"];
  it("selects a campaign participant for this encounter without changing custody", () => {
    const assignment = assignEncounterVehicleOperator({
      campaignMemberIds,
      encounterParticipants: [
        { userId: "alice", participantId: "alice-character" },
        { userId: "bob", participantId: "bob-character" },
      ],
      selectedParticipantId: "bob-character",
    });

    expect(assignment).toEqual({
      operatorUserId: "bob",
      operatorParticipantId: "bob-character",
    });
  });

  it("rejects an outsider or a campaign member who is not in the encounter", () => {
    expect(() =>
      assignEncounterVehicleOperator({
        campaignMemberIds,
        encounterParticipants: [
          { userId: "alice", participantId: "alice-character" },
        ],
        selectedParticipantId: "bob-character",
      }),
    ).toThrow(/particip|encontro/i);
    expect(() =>
      assignEncounterVehicleOperator({
        campaignMemberIds,
        encounterParticipants: [
          { userId: "outsider", participantId: "outsider-character" },
        ],
        selectedParticipantId: "outsider-character",
      }),
    ).toThrow(/campanha|membro/i);
  });
});
