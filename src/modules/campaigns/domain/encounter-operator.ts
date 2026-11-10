export interface EncounterVehicleOperatorAssignment {
  operatorUserId: string;
  operatorParticipantId: string;
}

export function assignEncounterVehicleOperator(input: {
  campaignMemberIds: readonly string[];
  encounterParticipants: readonly {
    userId: string;
    participantId: string;
  }[];
  selectedParticipantId: string;
}): EncounterVehicleOperatorAssignment {
  const participant = input.encounterParticipants.find(
    (candidate) => candidate.participantId === input.selectedParticipantId,
  );
  if (!participant) {
    throw new Error(
      "O operador selecionado precisa participar deste encontro.",
    );
  }
  if (!input.campaignMemberIds.includes(participant.userId)) {
    throw new Error("O operador precisa ser membro da campanha do veículo.");
  }
  return {
    operatorUserId: participant.userId,
    operatorParticipantId: participant.participantId,
  };
}
