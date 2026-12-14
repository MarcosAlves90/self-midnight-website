import { getStructuredVehicleFundingIssue } from "@/modules/character-assets/domain/vehicle-construction";
import {
  hasRemoteControlVehicleFeature,
  type CharacterAsset,
} from "@/modules/character-assets";
import type { Campaign } from "@/modules/campaigns";
import type {
  CampaignVehicleRecord,
  CampaignVehicleRemoteControl,
} from "./types";

export function parseCampaignVehicleRemoteControl(
  value: unknown,
): CampaignVehicleRemoteControl | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { sessionId, vehicleAssetId, operatorUserId, operatorCharacterId } =
    value as Record<string, unknown>;
  if (
    typeof sessionId !== "string" ||
    !sessionId.trim() ||
    typeof vehicleAssetId !== "string" ||
    !vehicleAssetId.trim() ||
    typeof operatorUserId !== "string" ||
    !operatorUserId.trim() ||
    typeof operatorCharacterId !== "string" ||
    !operatorCharacterId.trim()
  )
    return undefined;
  return { sessionId, vehicleAssetId, operatorUserId, operatorCharacterId };
}

// Deluxe Hero's Handbook p. 222 grants this control to the vehicle's owner.
// A campaign administrator manages assignment; that does not grant a different
// character the ability to operate the transmitter or alter encounter actions.
export function setCampaignVehicleRemoteControl(input: {
  campaign: Campaign;
  record: CampaignVehicleRecord;
  administratorId: string;
  expectedVersion: number;
  selection: { sessionId: string; vehicle: CharacterAsset } | null;
  now: Date;
}): CampaignVehicleRecord {
  const { campaign, record, administratorId, expectedVersion, selection, now } =
    input;
  if (
    !campaign.members.some(
      (member) =>
        member.userId === administratorId && member.role === "administrator",
    )
  ) {
    throw new Error("Somente administradores podem gerenciar controle remoto.");
  }
  if (
    record.campaignId !== campaign.id ||
    !campaign.vehicleAssetIds.includes(record.assetId)
  ) {
    throw new Error("O veículo não pertence à campanha.");
  }
  if (expectedVersion !== record.version) {
    throw new Error(
      "O veículo mudou; atualize antes de gerenciar o controle remoto.",
    );
  }
  if (!selection) {
    if (!record.remoteControl) return record;
    const next = { ...record, version: record.version + 1, updatedAt: now };
    delete next.remoteControl;
    return next;
  }

  const sessionId = selection.sessionId.trim();
  if (!sessionId || sessionId.length > 120) {
    throw new Error(
      "Informe um identificador de sessão com até 120 caracteres.",
    );
  }
  const asset = selection.vehicle;
  if (
    !record.groupAssetIds.includes(asset.id) ||
    asset.kind !== "equipment" ||
    asset.profile?.kind !== "vehicle" ||
    getStructuredVehicleFundingIssue(asset) !== undefined ||
    !hasRemoteControlVehicleFeature(asset.profile)
  ) {
    throw new Error(
      "O veículo selecionado precisa declarar a Feature Remote Control.",
    );
  }
  if (
    !campaign.members.some(
      (member) =>
        member.userId === record.owner.userId &&
        member.characterIds.includes(record.owner.characterId),
    )
  ) {
    throw new Error("A ficha proprietária deve estar vinculada à campanha.");
  }
  if (
    record.custody.kind === "member" &&
    (record.custody.userId !== record.owner.userId ||
      record.custody.characterId !== record.owner.characterId)
  ) {
    throw new Error(
      "Recolha o veículo antes de atribuir controle remoto à ficha proprietária.",
    );
  }
  return {
    ...record,
    remoteControl: {
      sessionId,
      vehicleAssetId: asset.id,
      operatorUserId: record.owner.userId,
      operatorCharacterId: record.owner.characterId,
    },
    version: record.version + 1,
    updatedAt: now,
  };
}
