import { getStructuredVehicleFundingIssue } from "@/modules/character-assets/domain/vehicle-construction";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import type { CharacterDocument } from "@/lib/types/character";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import type { CharacterAsset } from "@/modules/character-assets";
import {
  applyEncounterEvent,
  type EncounterParticipant,
  type EncounterPosition,
} from "@/modules/encounter-state";
import { applySessionEvent } from "@/modules/session-state";
import {
  setCampaignVehicleRemoteControl,
  type CampaignVehicleRecord,
} from "@/modules/vehicle-sharing";
import {
  resolveEncounterParticipantDrafts,
  type EncounterDocument,
} from "@/services/repository/encounter-repo";
import {
  campaignFromDocument,
  vehicleFromDocument,
} from "../campaigns/campaign-api";

export async function deployCampaignRemoteVehicle(input: {
  encounter: EncounterDocument;
  record: CampaignVehicleRecord;
  asset: CharacterAsset;
  owner: CharacterDocument;
  administratorId: string;
  position: EncounterPosition;
}) {
  const { encounter, asset, record, owner, administratorId, position } = input;
  if (encounter.adminId !== administratorId) {
    throw new Error(
      "Somente o administrador do encontro pode posicionar o veículo remoto.",
    );
  }
  if (
    encounter.status !== "active" ||
    encounter.state.started ||
    !encounter.session
  ) {
    throw new Error(
      "Posicione o veículo remoto em um encontro ainda não iniciado.",
    );
  }
  if (asset.profile?.kind !== "vehicle" || getStructuredVehicleFundingIssue(asset)) {
    throw new Error("O veículo precisa ter um perfil válido.");
  }
  if (
    Object.values(encounter.state.participants).some(
      (entry) =>
        (entry.userId === owner.userId && entry.characterId === owner.id) ||
        (entry.remoteCampaignVehicle?.operatorUserId === owner.userId &&
          entry.remoteCampaignVehicle?.operatorCharacterId === owner.id) ||
        (entry.vehicleAssetId !== undefined &&
          record.groupAssetIds.includes(entry.vehicleAssetId)),
    )
  ) {
    throw new Error(
      "O operador ou o grupo de veículos já possui uma posição na iniciativa.",
    );
  }
  const id = "campaign-remote:" + record.campaignId + ":" + record.assetId;
  const [operator] = await resolveEncounterParticipantDrafts(
    [{ userId: owner.userId, characterId: owner.id }],
    async () => owner,
  );
  const participant: EncounterParticipant = {
    id,
    label: asset.name + " (controle remoto)",
    initiative: operator.initiative,
    ...(operator.initiativeProfile
      ? { initiativeProfile: { ...operator.initiativeProfile, id } }
      : {}),
    ...(operator.initiativeTieBreak
      ? { initiativeTieBreak: operator.initiativeTieBreak }
      : {}),
    vehicleAssetId: asset.id,
    vehicleLabel: asset.name,
    vehicleProfile: asset.profile,
    ...(operator.vehicleOperator
      ? { vehicleOperator: operator.vehicleOperator }
      : {}),
    vehicleControlMode: "remote",
    vehiclePosition: position,
    remoteCampaignVehicle: {
      campaignId: record.campaignId,
      registryAssetId: record.assetId,
      operatorUserId: owner.userId,
      operatorCharacterId: owner.id,
    },
  };
  return {
    state: applyEncounterEvent(encounter.state, {
      type: "add-participant",
      participant,
    }).state,
    session: applySessionEvent(encounter.session, {
      type: "register-participant",
      kind: "character",
      participantId: id,
    }).state,
  };
}

export async function assertLiveCampaignRemoteVehicle(input: {
  db: Firestore;
  transaction: Transaction;
  encounterId: string;
  participant: EncounterParticipant;
  actorId: string;
  encounterAdminId: string;
  now: Date;
}) {
  const {
    db,
    transaction,
    encounterId,
    participant,
    actorId,
    encounterAdminId,
    now,
  } = input;
  const remote = participant.remoteCampaignVehicle;
  if (!remote) return;
  if (actorId !== encounterAdminId) {
    throw new Error(
      "Somente o administrador do encontro pode mover o veículo remoto.",
    );
  }
  const [campaignSnapshot, recordSnapshot, ownerSnapshot] = await Promise.all([
    transaction.get(db.collection("campaigns").doc(remote.campaignId)),
    transaction.get(
      db.collection("vehicleRegistry").doc(remote.registryAssetId),
    ),
    transaction.get(
      db
        .collection("users")
        .doc(remote.operatorUserId)
        .collection("characters")
        .doc(remote.operatorCharacterId),
    ),
  ]);
  if (
    !campaignSnapshot.exists ||
    !recordSnapshot.exists ||
    !ownerSnapshot.exists
  ) {
    throw new Error("O controle remoto da campanha não está disponível.");
  }
  const record = vehicleFromDocument(recordSnapshot.data()!);
  const owner = mapFirestoreToCharacter(
    ownerSnapshot.id,
    ownerSnapshot.data()!,
  );
  const assignment = record.remoteControl;
  const vehicle = owner.assets?.find(
    ({ id }) => id === assignment?.vehicleAssetId,
  );
  if (
    !assignment ||
    !vehicle ||
    owner.userId !== remote.operatorUserId ||
    assignment.sessionId !== encounterId ||
    assignment.vehicleAssetId !== participant.vehicleAssetId ||
    assignment.operatorUserId !== record.owner.userId ||
    assignment.operatorCharacterId !== record.owner.characterId ||
    assignment.operatorUserId !== remote.operatorUserId ||
    assignment.operatorCharacterId !== remote.operatorCharacterId
  ) {
    throw new Error("O controle remoto da campanha foi revogado ou alterado.");
  }
  setCampaignVehicleRemoteControl({
    campaign: campaignFromDocument(
      campaignSnapshot.id,
      campaignSnapshot.data()!,
    ),
    record,
    administratorId: actorId,
    expectedVersion: record.version,
    selection: { sessionId: encounterId, vehicle },
    now,
  });
}
