import type { Campaign } from "@/modules/campaigns";
import { isEquipmentVehicle } from "@/modules/character-assets/domain/alternate-vehicles";
import type { CharacterAsset } from "@/modules/character-assets";
import type {
  CampaignVehicleRecord,
  CreateCampaignVehicleRecordInput,
  VehicleCostShare,
} from "./types";

function memberOwnsCharacter(
  campaign: Campaign,
  userId: string,
  characterId: string,
): boolean {
  return campaign.members.some(
    (member) =>
      member.userId === userId && member.characterIds.includes(characterId),
  );
}

function assertMemberCharacter(
  campaign: Campaign,
  userId: string,
  characterId: string,
): void {
  if (!memberOwnsCharacter(campaign, userId, characterId)) {
    throw new Error("O personagem precisa pertencer a um membro da campanha.");
  }
}

function assertOwner(record: CampaignVehicleRecord, actorUserId: string): void {
  if (record.owner.userId !== actorUserId) {
    throw new Error(
      "Somente o proprietário pode oferecer ou emprestar o veículo.",
    );
  }
}

function assertAdministratorOrCustodian(
  record: CampaignVehicleRecord,
  campaign: Campaign,
  actorUserId: string,
): void {
  const isCustodian =
    record.custody.kind === "member" && record.custody.userId === actorUserId;
  const isAdministrator = campaign.members.some(
    (member) =>
      member.userId === actorUserId && member.role === "administrator",
  );
  if (!isCustodian && !isAdministrator) {
    throw new Error(
      "Somente o custodiante atual ou um administrador pode devolver o veículo.",
    );
  }
}

function withoutRemoteControl(
  record: CampaignVehicleRecord,
): CampaignVehicleRecord {
  const next = { ...record };
  delete next.remoteControl;
  return next;
}

function assertNoActiveLoan(record: CampaignVehicleRecord): void {
  if (record.custody.kind === "member") {
    throw new Error(
      "Devolva o veículo antes de iniciar outra cessão ou transferência.",
    );
  }
}

function normalizeCostShares(
  shares: readonly VehicleCostShare[],
  expectedCost: number,
  campaign: Campaign,
): VehicleCostShare[] {
  const users = new Set<string>();
  let total = 0;
  const normalized = shares.map((share) => {
    assertMemberCharacter(campaign, share.userId, share.characterId);
    if (users.has(share.userId)) {
      throw new Error(
        "Cada membro pode contribuir por no máximo um personagem.",
      );
    }
    users.add(share.userId);
    if (!Number.isInteger(share.equipmentPoints) || share.equipmentPoints < 0) {
      throw new Error("As contribuições devem ser inteiros não negativos.");
    }
    total += share.equipmentPoints;
    return { ...share };
  });
  if (total !== expectedCost) {
    throw new Error(
      "A soma das contribuições deve igualar o custo de Equipment.",
    );
  }
  return normalized;
}

export function createCampaignVehicleRecord(
  input: CreateCampaignVehicleRecordInput & {
    groupAssetIds?: readonly string[];
  },
): CampaignVehicleRecord {
  const now = input.now ?? new Date();
  assertMemberCharacter(
    input.campaign,
    input.ownerUserId,
    input.ownerCharacterId,
  );
  if (!isEquipmentVehicle(input.asset as CharacterAsset)) {
    throw new Error(
      "Somente veículos de Equipment podem entrar no registro da campanha.",
    );
  }
  const equipmentCost = input.equipmentCost ?? input.asset.pointCost;
  if (!Number.isInteger(equipmentCost) || equipmentCost < 0) {
    throw new Error("O custo do veículo deve ser um inteiro não negativo.");
  }
  const assetIds = [...new Set(input.groupAssetIds ?? [input.asset.id])];
  if (!assetIds.includes(input.asset.id)) {
    throw new Error("O grupo deve incluir o veículo-base registrado.");
  }

  return {
    campaignId: input.campaign.id,
    assetId: input.asset.id,
    groupAssetIds: assetIds,
    owner: {
      userId: input.ownerUserId,
      characterId: input.ownerCharacterId,
    },
    custody: { kind: "campaign-storage" },
    equipmentCost,
    ...(input.constructionPricingVersion === 1 ? { constructionPricingVersion: 1 as const } : {}),
    costShares: [
      {
        userId: input.ownerUserId,
        characterId: input.ownerCharacterId,
        equipmentPoints: equipmentCost,
      },
    ],
    version: 1,
    transferHistory: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function setCampaignVehicleCostShares(
  record: CampaignVehicleRecord,
  campaign: Campaign,
  actorUserId: string,
  shares: readonly VehicleCostShare[],
  expectedVersion: number,
  now = new Date(),
): CampaignVehicleRecord {
  assertOwner(record, actorUserId);
  if (record.version !== expectedVersion) {
    throw new Error(
      "O registro do veículo mudou; atualize antes de salvar as contribuições.",
    );
  }
  const costShares = normalizeCostShares(
    shares,
    record.equipmentCost,
    campaign,
  );
  return {
    ...record,
    costShares,
    version: record.version + 1,
    updatedAt: now,
  };
}

export function lendCampaignVehicle(
  record: CampaignVehicleRecord,
  campaign: Campaign,
  actorUserId: string,
  custodian: { userId: string; characterId: string },
  now = new Date(),
): CampaignVehicleRecord {
  assertOwner(record, actorUserId);
  assertNoActiveLoan(record);
  assertMemberCharacter(campaign, custodian.userId, custodian.characterId);
  if (custodian.userId === record.owner.userId) {
    throw new Error("Escolha outro membro para receber o veículo emprestado.");
  }
  return {
    ...withoutRemoteControl(record),
    custody: { kind: "member", ...custodian, since: now },
    version: record.version + 1,
    updatedAt: now,
  };
}

export function returnCampaignVehicle(
  record: CampaignVehicleRecord,
  campaign: Campaign,
  actorUserId: string,
  now = new Date(),
): CampaignVehicleRecord {
  if (record.custody.kind !== "member") {
    throw new Error("O veículo já está guardado na campanha.");
  }
  assertAdministratorOrCustodian(record, campaign, actorUserId);
  return {
    ...record,
    custody: { kind: "campaign-storage" },
    version: record.version + 1,
    updatedAt: now,
  };
}

export function createVehicleTransferOffer(
  record: CampaignVehicleRecord,
  campaign: Campaign,
  actorUserId: string,
  recipient: { userId: string; characterId: string },
  offerId: string,
  expiresAt: Date,
  now = new Date(),
): CampaignVehicleRecord {
  assertOwner(record, actorUserId);
  assertNoActiveLoan(record);
  assertMemberCharacter(campaign, recipient.userId, recipient.characterId);
  if (recipient.userId === record.owner.userId) {
    throw new Error("A transferência precisa indicar outro proprietário.");
  }
  if (record.transferOffer && record.transferOffer.expiresAt > now) {
    throw new Error("Já existe uma transferência aguardando aceite.");
  }
  if (!offerId.trim() || expiresAt <= now) {
    throw new Error("Informe uma transferência válida com prazo futuro.");
  }
  return {
    ...record,
    transferOffer: {
      id: offerId,
      fromUserId: record.owner.userId,
      fromCharacterId: record.owner.characterId,
      recipientUserId: recipient.userId,
      recipientCharacterId: recipient.characterId,
      offeredAt: now,
      expiresAt,
    },
    version: record.version + 1,
    updatedAt: now,
  };
}

export function acceptVehicleTransfer(
  record: CampaignVehicleRecord,
  campaign: Campaign,
  actorUserId: string,
  expectedVersionOrNow?: number | Date,
  currentTime = new Date(),
): CampaignVehicleRecord {
  const expectedVersion =
    typeof expectedVersionOrNow === "number" ? expectedVersionOrNow : undefined;
  const now =
    expectedVersionOrNow instanceof Date ? expectedVersionOrNow : currentTime;
  assertNoActiveLoan(record);
  const offer = record.transferOffer;
  if (!offer || offer.recipientUserId !== actorUserId) {
    throw new Error("Somente o destinatário pode aceitar esta transferência.");
  }
  if (offer.expiresAt <= now) {
    throw new Error("A oferta de transferência expirou.");
  }
  if (expectedVersion !== undefined && record.version !== expectedVersion) {
    throw new Error(
      "O veículo mudou; atualize antes de aceitar a transferência.",
    );
  }
  assertMemberCharacter(
    campaign,
    offer.recipientUserId,
    offer.recipientCharacterId,
  );
  const transferHistory = [
    ...record.transferHistory,
    {
      fromUserId: offer.fromUserId,
      fromCharacterId: offer.fromCharacterId,
      toUserId: offer.recipientUserId,
      toCharacterId: offer.recipientCharacterId,
      transferredAt: now,
    },
  ];
  return {
    ...withoutRemoteControl(record),
    owner: {
      userId: offer.recipientUserId,
      characterId: offer.recipientCharacterId,
    },
    costShares: [
      {
        userId: offer.recipientUserId,
        characterId: offer.recipientCharacterId,
        equipmentPoints: record.equipmentCost,
      },
    ],
    transferOffer: undefined,
    transferHistory,
    version: record.version + 1,
    updatedAt: now,
  };
}
