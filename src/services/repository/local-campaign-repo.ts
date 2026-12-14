import { assertCurrentStructuredVehicleFunding, isStructuredVehicleAsset } from "@/modules/vehicle-sharing/domain/structured-vehicle-funding";
import { getStructuredVehicleFundingIssue } from "@/modules/character-assets/domain/vehicle-construction";
import { campaignInvitationPath } from "@/lib/campaign-route";
import type { CharacterDocument } from "@/lib/types/character";
import {
  getEncounterCharacterLabel,
  getEncounterVehicleOptions,
  type EncounterCampaignVehicleSnapshot,
  type EncounterVehicleOption,
} from "./encounter-repo";
import type { CharacterAsset } from "@/modules/character-assets";
import { getAlternateVehicleGroup } from "@/modules/character-assets";
import {
  acceptCampaignInvitation,
  createCampaign,
  createCampaignInvitation,
  declineCampaignInvitation,
  leaveCampaign,
  registerCampaignCharacter,
  removeCampaignMember,
  revokeCampaignInvitation,
  type Campaign,
  type CampaignPowerPointGrant,
  type CampaignVehicleFundingRecord,
} from "@/modules/campaigns";
import {
  acceptVehicleTransfer,
  calculateAlternateVehicleGroupEquipmentCost,
  createCampaignVehicleRecord,
  createVehicleTransferOffer,
  lendCampaignVehicle,
  parseCampaignVehicleRemoteControl,
  setCampaignVehicleRemoteControl,
  returnCampaignVehicle,
  setCampaignVehicleCostShares,
  validateVehicleCostShares,
  type CampaignVehicleRecord,
  type VehicleCostShare,
} from "@/modules/vehicle-sharing";
import {
  notifyLocalPowerPointGrantStateChanged,
  commitLocalCampaignTransaction,
  LocalCharacterRepository,
} from "./local-character-repo";
import {
  readLocalPowerPointGrantState,
  tryReadLocalPowerPointGrantState,
  withLocalPowerPointGrantLock,
  writeLocalPowerPointGrantState,
} from "./local-power-point-state";
import {
  campaignPowerPointRecipientKey,
  projectCampaignVehicleFunding,
  stripProjectedCampaignAssets,
  visiblePowerPointGrants,
  type CampaignCommand,
  type CampaignDetail,
  type CampaignRepository,
  type CampaignVehicleCommand,
  type CampaignPowerPointGrantCommand,
} from "./campaign-repo";

const CAMPAIGNS_STORAGE_KEY = "midnight-local-campaigns-v1";

interface LocalCampaignRecord {
  campaign: Campaign;
  vehicles: CampaignVehicleRecord[];
  powerPointGrants: CampaignPowerPointGrant[];
}

function randomId(prefix: string): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${random}`;
}

function hashToken(token: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error(
      "O navegador precisa oferecer SHA-256 para processar convites.",
    );
  }
  const bytes = new TextEncoder().encode(token);
  return globalThis.crypto.subtle
    .digest("SHA-256", bytes)
    .then((digest) =>
      [...new Uint8Array(digest)]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join(""),
    );
}

function asDate(value: unknown): Date {
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isFinite(date.getTime()) ? date : new Date(0);
}

function reviveCampaign(value: unknown): Campaign | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  return {
    ...(raw as unknown as Campaign),
    members: Array.isArray(raw.members)
      ? raw.members.map((value) => {
          const member = value as Record<string, unknown>;
          return {
            ...member,
            userId: String(member.userId ?? ""),
            role: member.role === "administrator" ? "administrator" : "member",
            characterIds: Array.isArray(member.characterIds)
              ? member.characterIds.map(String)
              : [],
            joinedAt: asDate(member.joinedAt),
          };
        })
      : [],
    invitations: Array.isArray(raw.invitations)
      ? raw.invitations.map((value) => {
          const invitation = value as Record<string, unknown>;
          return {
            id: String(invitation.id ?? ""),
            createdBy: String(invitation.createdBy ?? ""),
            tokenHash: String(invitation.tokenHash ?? ""),
            createdAt: asDate(invitation.createdAt),
            expiresAt: asDate(invitation.expiresAt),
            ...(invitation.revokedAt
              ? { revokedAt: asDate(invitation.revokedAt) }
              : {}),
            ...(invitation.acceptedAt
              ? { acceptedAt: asDate(invitation.acceptedAt) }
              : {}),
            ...(invitation.declinedAt
              ? { declinedAt: asDate(invitation.declinedAt) }
              : {}),
          };
        })
      : [],
    vehicleAssetIds: Array.isArray(raw.vehicleAssetIds)
      ? raw.vehicleAssetIds.map(String)
      : [],
    version: Number.isInteger(raw.version) ? Number(raw.version) : 1,
    createdAt: asDate(raw.createdAt),
    updatedAt: asDate(raw.updatedAt),
  };
}

function reviveVehicle(value: unknown): CampaignVehicleRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  const owner = raw.owner as Record<string, unknown> | undefined;
  const custody = raw.custody as Record<string, unknown> | undefined;
  const offer = raw.transferOffer as Record<string, unknown> | undefined;
  return {
    ...(raw as unknown as CampaignVehicleRecord),
    remoteControl: parseCampaignVehicleRemoteControl(raw.remoteControl),
    campaignId: String(raw.campaignId ?? ""),
    assetId: String(raw.assetId ?? ""),
    groupAssetIds: Array.isArray(raw.groupAssetIds)
      ? raw.groupAssetIds.map(String)
      : [],
    owner: {
      userId: String(owner?.userId ?? ""),
      characterId: String(owner?.characterId ?? ""),
    },
    custody:
      custody?.kind === "member"
        ? {
            kind: "member",
            userId: String(custody.userId ?? ""),
            characterId: String(custody.characterId ?? ""),
            since: asDate(custody.since),
          }
        : { kind: "campaign-storage" },
    equipmentCost: Number(raw.equipmentCost ?? 0),
    costShares: Array.isArray(raw.costShares)
      ? raw.costShares.map((value) => {
          const share = value as Record<string, unknown>;
          return {
            userId: String(share.userId ?? ""),
            characterId: String(share.characterId ?? ""),
            equipmentPoints: Number(share.equipmentPoints ?? 0),
          };
        })
      : [],
    version: Number.isInteger(raw.version) ? Number(raw.version) : 1,
    ...(offer
      ? {
          transferOffer: {
            ...(offer as unknown as CampaignVehicleRecord["transferOffer"]),
            id: String(offer.id ?? ""),
            fromUserId: String(offer.fromUserId ?? ""),
            fromCharacterId: String(offer.fromCharacterId ?? ""),
            recipientUserId: String(offer.recipientUserId ?? ""),
            recipientCharacterId: String(offer.recipientCharacterId ?? ""),
            offeredAt: asDate(offer.offeredAt),
            expiresAt: asDate(offer.expiresAt),
          },
        }
      : {}),
    transferHistory: Array.isArray(raw.transferHistory)
      ? raw.transferHistory.map((value) => {
          const transfer = value as Record<string, unknown>;
          return {
            fromUserId: String(transfer.fromUserId ?? ""),
            fromCharacterId: String(transfer.fromCharacterId ?? ""),
            toUserId: String(transfer.toUserId ?? ""),
            toCharacterId: String(transfer.toCharacterId ?? ""),
            transferredAt: asDate(transfer.transferredAt),
          };
        })
      : [],
    createdAt: asDate(raw.createdAt),
    updatedAt: asDate(raw.updatedAt),
  };
}

function readStore(): LocalCampaignRecord[] {
  const localGrantState = tryReadLocalPowerPointGrantState();
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(CAMPAIGNS_STORAGE_KEY);
    if (!raw) return [];
    const values = JSON.parse(raw) as unknown[];
    return values.flatMap((value) => {
      if (typeof value !== "object" || value === null) return [];
      const entry = value as Record<string, unknown>;
      const campaign = reviveCampaign(entry.campaign);
      if (!campaign) return [];
      const powerPointGrants = Array.isArray(entry.powerPointGrants)
        ? entry.powerPointGrants.flatMap((value) => {
            if (typeof value !== "object" || value === null) return [];
            const grant = value as Record<string, unknown>;
            if (
              typeof grant.id !== "string" ||
              typeof grant.campaignId !== "string" ||
              !Number.isSafeInteger(grant.amount) ||
              Number(grant.amount) <= 0 ||
              typeof grant.source !== "string" ||
              typeof grant.reason !== "string" ||
              typeof grant.createdBy !== "string" ||
              !Array.isArray(grant.recipients)
            )
              return [];
            const recipients = grant.recipients.flatMap((recipient) => {
              if (typeof recipient !== "object" || recipient === null)
                return [];
              const item = recipient as Record<string, unknown>;
              if (
                typeof item.userId !== "string" ||
                typeof item.characterId !== "string" ||
                !Number.isSafeInteger(item.balanceBefore) ||
                !Number.isSafeInteger(item.balanceAfter)
              )
                return [];
              return [
                {
                  userId: item.userId,
                  characterId: item.characterId,
                  balanceBefore: Number(item.balanceBefore),
                  balanceAfter: Number(item.balanceAfter),
                },
              ];
            });
            return recipients.length
              ? [
                  {
                    id: grant.id,
                    campaignId: grant.campaignId,
                    amount: Number(grant.amount),
                    source: grant.source,
                    reason: grant.reason,
                    createdBy: grant.createdBy,
                    createdAt: asDate(grant.createdAt),
                    recipients,
                  },
                ]
              : [];
          })
        : [];
      const grantById = new Map(
        powerPointGrants.map((grant) => [grant.id, grant]),
      );
      for (const grant of localGrantState?.grants ?? []) {
        if (grant.campaignId === campaign.id) grantById.set(grant.id, grant);
      }
      return [
        {
          campaign,
          vehicles: Array.isArray(entry.vehicles)
            ? entry.vehicles
                .map(reviveVehicle)
                .filter(
                  (vehicle): vehicle is CampaignVehicleRecord =>
                    vehicle !== null,
                )
            : [],
          powerPointGrants: [...grantById.values()],
        },
      ];
    });
  } catch {
    return [];
  }
}

function migrateLegacyPowerPointGrants(
  records: readonly LocalCampaignRecord[],
  current = tryReadLocalPowerPointGrantState(),
): void {
  if (!current) return;

  const grantsById = new Map<string, CampaignPowerPointGrant>();
  for (const record of records) {
    for (const grant of record.powerPointGrants) {
      grantsById.set(JSON.stringify([grant.campaignId, grant.id]), grant);
    }
  }
  for (const grant of current.grants) {
    grantsById.set(JSON.stringify([grant.campaignId, grant.id]), grant);
  }

  const balancesByKey = new Map(
    current.balances.map((balance) => [
      campaignPowerPointRecipientKey(balance.userId, balance.characterId),
      balance,
    ]),
  );
  const earnedByKey = new Map<string, (typeof current.balances)[number]>();
  for (const grant of grantsById.values()) {
    for (const recipient of grant.recipients) {
      const key = campaignPowerPointRecipientKey(
        recipient.userId,
        recipient.characterId,
      );
      const balance = Math.max(
        earnedByKey.get(key)?.balance ?? 0,
        recipient.balanceAfter,
      );
      if (!Number.isSafeInteger(balance)) {
        throw new Error(
          "O saldo do personagem não pode ser atualizado com segurança.",
        );
      }
      earnedByKey.set(key, {
        userId: recipient.userId,
        characterId: recipient.characterId,
        balance,
      });
    }
  }

  let changed = grantsById.size !== current.grants.length;
  for (const [key, earned] of earnedByKey) {
    const stored = balancesByKey.get(key);
    if (!stored || stored.balance < earned.balance) {
      balancesByKey.set(key, {
        ...earned,
        balance: Math.max(stored?.balance ?? 0, earned.balance),
      });
      changed = true;
    }
  }
  if (changed) {
    writeLocalPowerPointGrantState({
      grants: [...grantsById.values()],
      balances: [...balancesByKey.values()],
    });
  }
}

function requireCampaignMember(campaign: Campaign, userId: string): void {
  if (!campaign.members.some((member) => member.userId === userId)) {
    throw new Error("Apenas membros da campanha podem consultar esses dados.");
  }
}

function requireVersion(actual: number, expected: number): void {
  if (actual !== expected)
    throw new Error(
      "A campanha ou veículo mudou; atualize antes de continuar.",
    );
}

function fundingForRecord(
  record: CampaignVehicleRecord,
  shares: readonly VehicleCostShare[],
  label: string,
): Map<string, CampaignVehicleFundingRecord[]> {
  const result = new Map<string, CampaignVehicleFundingRecord[]>();
  const add = (
    share: VehicleCostShare,
    role: CampaignVehicleFundingRecord["role"],
  ) => {
    const key = `${share.userId}/${share.characterId}`;
    result.set(key, [
      ...(result.get(key) ?? []),
      {
        campaignId: record.campaignId,
        vehicleAssetId: record.assetId,
        groupAssetIds: [...record.groupAssetIds],
        vehicleName: label,
        canonicalEquipmentCost: record.equipmentCost,
        contributionPoints: share.equipmentPoints,
        ownerUserId: record.owner.userId,
        ownerCharacterId: record.owner.characterId,
        role,
      },
    ]);
  };
  const owner = shares.find(
    (share) =>
      share.userId === record.owner.userId &&
      share.characterId === record.owner.characterId,
  );
  add(
    owner ?? {
      userId: record.owner.userId,
      characterId: record.owner.characterId,
      equipmentPoints: 0,
    },
    "owner",
  );
  for (const share of shares) {
    if (
      share.userId !== record.owner.userId ||
      share.characterId !== record.owner.characterId
    ) {
      if (share.equipmentPoints > 0) add(share, "contributor");
    }
  }
  return result;
}

function updateFunding(
  record: CampaignVehicleRecord,
  shares: readonly VehicleCostShare[],
  label: string,
  characters: readonly CharacterDocument[],
  remove = false,
): Array<{
  userId: string;
  characterId: string;
  updates: Record<string, unknown>;
}> {
  const replacement = remove
    ? new Map()
    : fundingForRecord(record, shares, label);
  const marker = `${record.campaignId}/${record.assetId}`;
  return characters.map((character) => ({
    userId: character.userId,
    characterId: character.id,
    updates: {
      campaignVehicleFunding: [
        ...(character.campaignVehicleFunding ?? []).filter(
          (entry) => entry.headquarters !== undefined || `${entry.campaignId}/${entry.vehicleAssetId}` !== marker,
        ),
        ...(replacement.get(`${character.userId}/${character.id}`) ?? []),
      ],
    },
  }));
}

function cleanCharacterAssets(character: CharacterDocument): CharacterAsset[] {
  return stripProjectedCampaignAssets(character.assets) ?? [];
}

export class LocalCampaignRepository implements CampaignRepository {
  constructor(public readonly userId: string) {}

  async listCampaigns(): Promise<Campaign[]> {
    return readStore()
      .map((entry) => entry.campaign)
      .filter((campaign) =>
        campaign.members.some((member) => member.userId === this.userId),
      )
      .sort(
        (left, right) => right.updatedAt.getTime() - left.updatedAt.getTime(),
      );
  }

  async getCampaign(campaignId: string): Promise<CampaignDetail> {
    const entry = this.getEntry(campaignId);
    requireCampaignMember(entry.campaign, this.userId);
    const vehicles = await Promise.all(
      entry.vehicles.map(async (record) => {
        const character = await new LocalCharacterRepository(
          record.owner.userId,
        ).getCharacter(record.owner.characterId);
        return {
          record,
          assets: (character?.assets ?? []).filter((asset) =>
            record.groupAssetIds.includes(asset.id),
          ),
        };
      }),
    );
    return {
      campaign: entry.campaign,
      vehicles,
      powerPointGrants: visiblePowerPointGrants(
        entry.campaign,
        this.userId,
        entry.powerPointGrants,
      ),
    };
  }

  async listEncounterVehicleOptions(
    operatorUserId: string,
    operatorCharacterId: string,
  ): Promise<EncounterVehicleOption[]> {
    const options: EncounterVehicleOption[] = [];
    for (const entry of readStore()) {
      const campaign = entry.campaign;
      const actorIsMember = campaign.members.some(
        (member) => member.userId === this.userId,
      );
      const operatorIsLinked = campaign.members.some(
        (member) =>
          member.userId === operatorUserId &&
          member.characterIds.includes(operatorCharacterId),
      );
      if (!actorIsMember || !operatorIsLinked) continue;

      for (const record of entry.vehicles) {
        if (
          record.campaignId !== campaign.id ||
          !campaign.vehicleAssetIds.includes(record.assetId)
        ) {
          continue;
        }
        if (
          record.custody.kind === "member" &&
          (record.custody.userId !== operatorUserId ||
            record.custody.characterId !== operatorCharacterId)
        ) {
          continue;
        }
        const owner = await this.getCharacter(
          record.owner.userId,
          record.owner.characterId,
        );
        if (!owner) continue;
        const grouped = this.resolveRegisteredVehicleGroup(
          record,
          owner,
          record.assetId,
        );
        const ownerLabel = getEncounterCharacterLabel(owner);
        const custodyLabel =
          record.custody.kind === "member"
            ? `${operatorUserId} · ${operatorCharacterId}`
            : "armazenado pela campanha";
        options.push(
          ...getEncounterVehicleOptions(owner, { campaignFunded: true })
            .filter((vehicle) => grouped.ids.includes(vehicle.id))
            .map((vehicle) => ({
              ...vehicle,
              campaignId: campaign.id,
              label: `${vehicle.label} · ${campaign.name} · proprietário ${ownerLabel} · custódia ${custodyLabel}`,
            })),
        );
      }
    }
    return options;
  }

  async resolveEncounterVehicle(
    campaignId: string,
    vehicleAssetId: string,
    operator: { userId: string; characterId: string },
  ): Promise<EncounterCampaignVehicleSnapshot | null> {
    const entry = this.getEntry(campaignId);
    const campaign = entry.campaign;
    requireCampaignMember(campaign, this.userId);
    const operatorIsLinked = campaign.members.some(
      (member) =>
        member.userId === operator.userId &&
        member.characterIds.includes(operator.characterId),
    );
    if (!operatorIsLinked) {
      throw new Error(
        "O operador precisa ser um personagem vinculado à campanha.",
      );
    }
    const record = entry.vehicles.find((candidate) =>
      candidate.groupAssetIds.includes(vehicleAssetId),
    );
    if (!record) return null;
    if (
      record.campaignId !== campaign.id ||
      !campaign.vehicleAssetIds.includes(record.assetId)
    ) {
      throw new Error(
        "O registro do veículo não pertence à campanha selecionada.",
      );
    }
    if (
      record.custody.kind === "member" &&
      (record.custody.userId !== operator.userId ||
        record.custody.characterId !== operator.characterId)
    ) {
      throw new Error("O veículo está emprestado a outro personagem.");
    }
    const owner = await this.getCharacter(
      record.owner.userId,
      record.owner.characterId,
    );
    if (!owner)
      throw new Error("A ficha proprietária do veículo não foi encontrada.");
    const grouped = this.resolveRegisteredVehicleGroup(
      record,
      owner,
      vehicleAssetId,
    );
    if (!grouped.assets.some((asset) => asset.id === vehicleAssetId)) {
      throw new Error(
        "O veículo selecionado não pertence ao grupo registrado.",
      );
    }
    if (
      !getEncounterVehicleOptions(owner, { campaignFunded: true }).some(
        (vehicle) => vehicle.id === vehicleAssetId,
      )
    ) {
      throw new Error("O perfil congelado do veículo é inválido.");
    }
    const ownerMember = campaign.members.some(
      (member) =>
        member.userId === record.owner.userId &&
        member.characterIds.includes(record.owner.characterId),
    );
    if (!ownerMember) {
      throw new Error(
        "O proprietário não possui uma ficha vinculada à campanha.",
      );
    }
    const custody =
      record.custody.kind === "member"
        ? {
            kind: "member" as const,
            userId: record.custody.userId,
            characterId: record.custody.characterId,
            label: `${record.custody.userId} · ${record.custody.characterId}`,
          }
        : { kind: "campaign-storage" as const };
    return {
      ownerCharacter: owner,
      context: {
        campaignId: campaign.id,
        campaignName: campaign.name,
        owner: {
          userId: record.owner.userId,
          characterId: record.owner.characterId,
          label: getEncounterCharacterLabel(owner),
        },
        custody,
      },
    };
  }

  private resolveRegisteredVehicleGroup(
    record: CampaignVehicleRecord,
    owner: CharacterDocument,
    selectedAssetId: string,
  ) {
    const assets = cleanCharacterAssets(owner);
    const selected = assets.find((asset) => asset.id === selectedAssetId);
    if (
      !selected ||
      selected.kind !== "equipment" ||
      selected.profile?.kind !== "vehicle"
    ) {
      throw new Error("O veículo registrado não existe na ficha proprietária.");
    }
    const group = getAlternateVehicleGroup(assets, selectedAssetId);
    if (
      !group &&
      (selected.alternateVehicle ||
        assets.some(
          (asset) => asset.alternateVehicle?.baseVehicleAssetId === selected.id,
        ))
    ) {
      throw new Error(
        "O grupo de veículos alternativos registrado está inválido.",
      );
    }
    const groupedAssets = group?.vehicles ?? [selected];
    const actualIds = groupedAssets.map((asset) => asset.id).sort();
    const expectedIds = [...record.groupAssetIds].sort();
    if (
      actualIds.length !== expectedIds.length ||
      actualIds.some((id, index) => id !== expectedIds[index])
    ) {
      throw new Error(
        "O grupo do veículo mudou; atualize a campanha antes de operar.",
      );
    }
    assertCurrentStructuredVehicleFunding(assets, record);
    return { assets: groupedAssets, ids: actualIds };
  }

  async previewInvitation(
    campaignId: string,
    token: string,
  ): Promise<{ campaignId: string; campaignName: string; expiresAt: Date }> {
    const entry = this.getEntry(campaignId);
    const hash = await hashToken(token);
    const invitation = entry.campaign.invitations.find(
      (candidate) => candidate.tokenHash === hash,
    );
    if (
      !invitation ||
      invitation.revokedAt ||
      invitation.acceptedAt ||
      invitation.declinedAt ||
      invitation.expiresAt <= new Date()
    ) {
      throw new Error(
        "Este convite expirou, foi revogado ou já foi respondido.",
      );
    }
    return {
      campaignId,
      campaignName: entry.campaign.name,
      expiresAt: invitation.expiresAt,
    };
  }

  async createCampaign(name: string): Promise<CampaignDetail> {
    return withLocalPowerPointGrantLock(async () => {
      const state = readStore();
      const campaign = createCampaign({
        id: randomId("campaign"),
        name,
        ownerUserId: this.userId,
      });
      const entry = { campaign, vehicles: [], powerPointGrants: [] };
      this.commit([...state, entry], []);
      return entry;
    });
  }

  async runPowerPointGrant(
    campaignId: string,
    command: CampaignPowerPointGrantCommand,
  ): Promise<CampaignDetail> {
    return withLocalPowerPointGrantLock(() =>
      this.runPowerPointGrantUnlocked(campaignId, command),
    );
  }

  private async runPowerPointGrantUnlocked(
    campaignId: string,
    command: CampaignPowerPointGrantCommand,
  ): Promise<CampaignDetail> {
    const state = readStore();
    const index = state.findIndex((entry) => entry.campaign.id === campaignId);
    if (index < 0) throw new Error("Campanha não encontrada.");
    const entry = state[index];
    requireCampaignMember(entry.campaign, this.userId);
    if (
      !entry.campaign.members.some(
        (member) =>
          member.userId === this.userId && member.role === "administrator",
      )
    ) {
      throw new Error("Somente um administrador pode conceder Power Points.");
    }
    const idempotencyKey = command.idempotencyKey;
    const source = command.source.trim();
    const reason = command.reason.trim();
    if (
      typeof idempotencyKey !== "string" ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(idempotencyKey)
    ) {
      throw new Error("A chave da concessão é inválida.");
    }
    if (!Number.isSafeInteger(command.amount) || command.amount <= 0)
      throw new Error("A quantidade deve ser um inteiro positivo.");
    if (!source || source.length > 200)
      throw new Error("Informe uma origem válida (máximo de 200 caracteres).");
    if (!reason || reason.length > 1000)
      throw new Error("Informe um motivo válido (máximo de 1000 caracteres).");
    if (command.recipients.length < 1 || command.recipients.length > 499)
      throw new Error("Selecione entre 1 e 499 personagens.");
    const recipientKeys = command.recipients.map(({ userId, characterId }) =>
      campaignPowerPointRecipientKey(userId, characterId),
    );
    if (new Set(recipientKeys).size !== recipientKeys.length)
      throw new Error("Há personagens duplicados na concessão.");
    const normalizedRecipients = command.recipients
      .map(({ userId, characterId }) => ({ userId, characterId }))
      .sort((left, right) =>
        campaignPowerPointRecipientKey(
          left.userId,
          left.characterId,
        ).localeCompare(
          campaignPowerPointRecipientKey(right.userId, right.characterId),
        ),
      );
    const matchesRequest = (grant: CampaignPowerPointGrant) => {
      const sameRecipients =
        grant.recipients.length === normalizedRecipients.length &&
        grant.recipients.every((recipient, recipientIndex) => {
          const requested = normalizedRecipients[recipientIndex];
          return (
            recipient.userId === requested.userId &&
            recipient.characterId === requested.characterId
          );
        });
      return (
        grant.amount === command.amount &&
        grant.source === source &&
        grant.reason === reason &&
        sameRecipients
      );
    };
    const prior = entry.powerPointGrants.find(
      (grant) => grant.id === idempotencyKey,
    );
    if (prior) {
      if (!matchesRequest(prior)) {
        throw new Error(
          "A chave da concessão já foi usada com dados diferentes.",
        );
      }
      migrateLegacyPowerPointGrants(state, readLocalPowerPointGrantState());
      return this.getCampaign(campaignId);
    }
    const grantState = readLocalPowerPointGrantState();
    const grantsById = new Map<string, CampaignPowerPointGrant>();
    for (const grant of [
      ...state.flatMap((record) => record.powerPointGrants),
      ...grantState.grants,
    ]) {
      grantsById.set(JSON.stringify([grant.campaignId, grant.id]), grant);
    }
    const balancesByKey = new Map(
      grantState.balances.map((balance) => [
        campaignPowerPointRecipientKey(balance.userId, balance.characterId),
        balance,
      ]),
    );
    const earnedBalances = new Map<
      string,
      { userId: string; characterId: string; balance: number }
    >();
    for (const grant of grantsById.values()) {
      for (const recipient of grant.recipients) {
        const key = campaignPowerPointRecipientKey(
          recipient.userId,
          recipient.characterId,
        );
        const balance = Math.max(
          earnedBalances.get(key)?.balance ?? 0,
          recipient.balanceAfter,
        );
        if (!Number.isSafeInteger(balance)) {
          throw new Error(
            "O saldo do personagem não pode ser atualizado com segurança.",
          );
        }
        earnedBalances.set(key, {
          userId: recipient.userId,
          characterId: recipient.characterId,
          balance,
        });
      }
    }
    for (const [key, earned] of earnedBalances) {
      const current = balancesByKey.get(key);
      balancesByKey.set(key, {
        ...earned,
        balance: Math.max(current?.balance ?? 0, earned.balance),
      });
    }
    const recipients = [];
    const characterRepositories = new Map<string, LocalCharacterRepository>();
    for (const { userId, characterId } of normalizedRecipients) {
      const member = entry.campaign.members.find(
        (candidate) => candidate.userId === userId,
      );
      if (!member?.characterIds.includes(characterId))
        throw new Error(
          "O personagem não está vinculado a um membro da campanha.",
        );
      let characterRepository = characterRepositories.get(userId);
      if (!characterRepository) {
        characterRepository = new LocalCharacterRepository(userId);
        characterRepository.refreshFromStorage();
        characterRepositories.set(userId, characterRepository);
      }
      const character = await characterRepository.getCharacter(characterId);
      if (!character || character.userId !== userId)
        throw new Error("Personagem não encontrado ou sem acesso.");
      const key = campaignPowerPointRecipientKey(userId, characterId);
      const balanceBefore = Math.max(
        character.awardedPowerPoints ?? 0,
        balancesByKey.get(key)?.balance ?? 0,
      );
      const balanceAfter = balanceBefore + command.amount;
      if (
        !Number.isSafeInteger(balanceBefore) ||
        balanceBefore < 0 ||
        !Number.isSafeInteger(balanceAfter)
      ) {
        throw new Error(
          "O saldo do personagem não pode ser atualizado com segurança.",
        );
      }
      const recipient = { userId, characterId, balanceBefore, balanceAfter };
      recipients.push(recipient);
      balancesByKey.set(key, {
        userId,
        characterId,
        balance: balanceAfter,
      });
    }
    const grant: CampaignPowerPointGrant = {
      id: idempotencyKey,
      campaignId,
      amount: command.amount,
      source,
      reason,
      createdBy: this.userId,
      createdAt: new Date(),
      recipients,
    };
    grantsById.set(JSON.stringify([grant.campaignId, grant.id]), grant);
    writeLocalPowerPointGrantState({
      grants: [...grantsById.values()],
      balances: [...balancesByKey.values()],
    });
    notifyLocalPowerPointGrantStateChanged(
      normalizedRecipients.map((recipient) => recipient.userId),
    );
    return this.getCampaign(campaignId);
  }

  async runCampaignCommand(
    campaignId: string,
    command: CampaignCommand,
  ): Promise<{ detail?: CampaignDetail; invitationUrl?: string }> {
    return withLocalPowerPointGrantLock(() =>
      this.runCampaignCommandUnlocked(campaignId, command),
    );
  }

  private async runCampaignCommandUnlocked(
    campaignId: string,
    command: CampaignCommand,
  ): Promise<{ detail?: CampaignDetail; invitationUrl?: string }> {
    const state = readStore();
    const index = state.findIndex((entry) => entry.campaign.id === campaignId);
    if (index < 0) throw new Error("Campanha não encontrada.");
    const entry = state[index];
    let campaign = entry.campaign;
    let invitationToken: string | undefined;
    const now = new Date();

    if (
      command.type === "accept-invitation" ||
      command.type === "decline-invitation"
    ) {
      const tokenHash = await hashToken(command.token);
      campaign =
        command.type === "accept-invitation"
          ? acceptCampaignInvitation(campaign, tokenHash, this.userId, now)
          : declineCampaignInvitation(campaign, tokenHash, this.userId, now);
    } else {
      requireCampaignMember(campaign, this.userId);
      requireVersion(campaign.version, command.expectedVersion);
      switch (command.type) {
        case "create-invitation": {
          invitationToken = randomId("join");
          campaign = createCampaignInvitation(
            campaign,
            {
              id: randomId("invite"),
              createdBy: this.userId,
              tokenHash: await hashToken(invitationToken),
              expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
            },
            this.userId,
            now,
          );
          break;
        }
        case "revoke-invitation":
          campaign = revokeCampaignInvitation(
            campaign,
            command.invitationId,
            this.userId,
            now,
          );
          break;
        case "link-character": {
          const characterRepository = new LocalCharacterRepository(this.userId);
          characterRepository.refreshFromStorage();
          const characters = await characterRepository.listCharacters();
          campaign = registerCampaignCharacter(
            campaign,
            this.userId,
            command.characterId,
            characters.map((character) => character.id),
            now,
          );
          break;
        }
        case "remove-member":
        case "leave": {
          const targetUserId =
            command.type === "leave" ? this.userId : command.userId;
          this.assertMemberHasNoVehicleResponsibilities(
            entry.vehicles,
            targetUserId,
          );
          campaign =
            command.type === "leave"
              ? leaveCampaign(campaign, this.userId, now)
              : removeCampaignMember(campaign, targetUserId, this.userId, now);
          break;
        }
      }
    }

    const next = [...state];
    next[index] = { ...entry, campaign };
    this.commit(next, []);
    if (command.type === "decline-invitation") return {};
    return {
      detail: await this.getCampaign(campaignId),
      ...(invitationToken
        ? {
            invitationUrl: `${window.location.origin}${campaignInvitationPath(campaignId, invitationToken)}`,
          }
        : {}),
    };
  }

  async runVehicleCommand(
    campaignId: string,
    command: CampaignVehicleCommand,
  ): Promise<CampaignDetail> {
    return withLocalPowerPointGrantLock(() =>
      this.runVehicleCommandUnlocked(campaignId, command),
    );
  }

  private async runVehicleCommandUnlocked(
    campaignId: string,
    command: CampaignVehicleCommand,
  ): Promise<CampaignDetail> {
    const state = readStore();
    const campaignIndex = state.findIndex(
      (entry) => entry.campaign.id === campaignId,
    );
    if (campaignIndex < 0) throw new Error("Campanha não encontrada.");
    const entry = state[campaignIndex];
    requireCampaignMember(entry.campaign, this.userId);
    const now = new Date();
    let vehicles = [...entry.vehicles];
    let campaign = entry.campaign;
    let characterChanges: Array<{
      userId: string;
      characterId: string;
      updates: Record<string, unknown>;
    }> = [];

    if (command.type === "register") {
      const member = campaign.members.find(
        (candidate) => candidate.userId === this.userId,
      );
      if (!member?.characterIds.includes(command.characterId)) {
        throw new Error(
          "Vincule o personagem à campanha antes de registrar seus veículos.",
        );
      }
      const characterRepository = new LocalCharacterRepository(this.userId);
      characterRepository.refreshFromStorage();
      const character = await characterRepository.getCharacter(
        command.characterId,
      );
      if (!character)
        throw new Error("O personagem proprietário não foi encontrado.");
      const assets = cleanCharacterAssets(character);
      const selected = assets.find((asset) => asset.id === command.assetId);
      if (
        !selected ||
        selected.kind !== "equipment" ||
        selected.profile?.kind !== "vehicle"
      ) {
        throw new Error("O veículo precisa existir na ficha do proprietário.");
      }
      const group = getAlternateVehicleGroup(assets, command.assetId);
      if (
        !group &&
        (selected.alternateVehicle ||
          assets.some(
            (asset) =>
              asset.alternateVehicle?.baseVehicleAssetId === selected.id,
          ))
      ) {
        throw new Error("O grupo de veículos alternativos está inválido.");
      }
      const base = group?.baseVehicle ?? selected;
      const groupedAssets = group?.vehicles ?? [selected];
      for (const item of groupedAssets) {
        const issue = getStructuredVehicleFundingIssue(item);
        if (issue) throw new Error(issue);
      }
      const alternateCosts = groupedAssets
        .filter((asset) => asset.id !== base.id)
        .map((asset) => {
          if (!asset.alternateVehicle) {
            throw new Error("O grupo contém um alternativo sem custo normal.");
          }
          return asset.alternateVehicle.fullPointCost;
        });
      const equipmentCost = calculateAlternateVehicleGroupEquipmentCost(
        base.pointCost,
        alternateCosts,
      );
      if (
        state.some((candidate) =>
          candidate.vehicles.some((vehicle) =>
            vehicle.groupAssetIds.includes(base.id),
          ),
        )
      ) {
        throw new Error("Este veículo já está registrado em uma campanha.");
      }
      const record = createCampaignVehicleRecord({
        campaign,
        asset: base,
        ownerUserId: this.userId,
        ownerCharacterId: command.characterId,
        groupAssetIds: groupedAssets.map((asset) => asset.id),
        ...(groupedAssets.some(isStructuredVehicleAsset) ? { constructionPricingVersion: 1 as const } : {}),
        equipmentCost,
        now,
      });
      vehicles.push(record);
      campaign = {
        ...campaign,
        vehicleAssetIds: [
          ...new Set([...campaign.vehicleAssetIds, record.assetId]),
        ],
        version: campaign.version + 1,
        updatedAt: now,
      };
      characterChanges = this.fundingChanges(
        record,
        record.costShares,
        base.name,
        [character],
      );
    } else {
      const recordIndex = vehicles.findIndex(
        (vehicle) => vehicle.assetId === command.assetId,
      );
      if (recordIndex < 0)
        throw new Error("O veículo não está registrado nesta campanha.");
      const record = vehicles[recordIndex];
      requireVersion(record.version, command.expectedVersion);
      let nextRecord = record;
      campaign = { ...campaign, version: campaign.version + 1, updatedAt: now };

      switch (command.type) {
        case "set-remote-control": {
          if (
            !campaign.members.some(
              ({ userId, role }) =>
                userId === this.userId && role === "administrator",
            )
          ) {
            throw new Error(
              "Somente administradores podem gerenciar controle remoto.",
            );
          }
          let selection: Parameters<
            typeof setCampaignVehicleRemoteControl
          >[0]["selection"] = null;
          if (command.selection) {
            if (command.selection.initialPosition) {
              throw new Error(
                "O posicionamento tático exige uma campanha conectada.",
              );
            }
            const repository = new LocalCharacterRepository(
              record.owner.userId,
            );
            repository.refreshFromStorage();
            const owner = await repository.getCharacter(
              record.owner.characterId,
            );
            const selectedAssetId = command.selection.vehicleAssetId;
            const vehicle =
              owner?.userId === record.owner.userId
                ? this.resolveRegisteredVehicleGroup(record, owner, selectedAssetId)
                    .assets.find(({ id }) => id === selectedAssetId)
                : undefined;
            if (!vehicle)
              throw new Error("O veículo não existe na ficha proprietária.");
            selection = { sessionId: command.selection.sessionId, vehicle };
          }
          nextRecord = setCampaignVehicleRemoteControl({
            campaign,
            record,
            administratorId: this.userId,
            expectedVersion: command.expectedVersion,
            selection,
            now,
          });
          break;
        }
        case "lend":
          nextRecord = lendCampaignVehicle(
            record,
            campaign,
            this.userId,
            {
              userId: command.custodianUserId,
              characterId: command.custodianCharacterId,
            },
            now,
          );
          break;
        case "return":
          nextRecord = returnCampaignVehicle(
            record,
            campaign,
            this.userId,
            now,
          );
          break;
        case "cost-shares": {
          const valid = validateVehicleCostShares(
            command.shares,
            record.equipmentCost,
            campaign.members.map((member) => member.userId),
          );
          if (!valid.valid)
            throw new Error(valid.reason ?? "Divisão de Equipment inválida.");
          const owner = await this.getCharacter(
            record.owner.userId,
            record.owner.characterId,
          );
          const name = owner?.assets?.find(
            (asset) => asset.id === record.assetId,
          )?.name;
          if (!owner || !name)
            throw new Error("O veículo não existe mais na ficha proprietária.");
          assertCurrentStructuredVehicleFunding(cleanCharacterAssets(owner), record);
          nextRecord = setCampaignVehicleCostShares(
            record,
            campaign,
            this.userId,
            command.shares,
            command.expectedVersion,
            now,
          );
          const participants = await this.loadFundingCharacters(
            record,
            command.shares,
          );
          characterChanges = this.fundingChanges(
            nextRecord,
            command.shares,
            name,
            participants,
          );
          break;
        }
        case "offer-transfer":
          nextRecord = createVehicleTransferOffer(
            record,
            campaign,
            this.userId,
            {
              userId: command.recipientUserId,
              characterId: command.recipientCharacterId,
            },
            randomId("transfer"),
            new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
            now,
          );
          break;
        case "accept-transfer": {
          const offer = record.transferOffer;
          if (!offer)
            throw new Error("Não existe transferência aguardando aceite.");
          const participants = await this.loadFundingCharacters(record, [
            ...record.costShares,
            {
              userId: offer.recipientUserId,
              characterId: offer.recipientCharacterId,
              equipmentPoints: 0,
            },
          ]);
          const source = participants.find(
            (character) =>
              character.userId === record.owner.userId &&
              character.id === record.owner.characterId,
          );
          const destination = participants.find(
            (character) =>
              character.userId === offer.recipientUserId &&
              character.id === offer.recipientCharacterId,
          );
          if (!source || !destination)
            throw new Error(
              "As fichas da transferência não foram encontradas.",
            );
          const sourceAssets = cleanCharacterAssets(source);
          const destinationAssets = cleanCharacterAssets(destination);
          assertCurrentStructuredVehicleFunding(sourceAssets, record);
          const movedAssets = sourceAssets.filter((asset) =>
            record.groupAssetIds.includes(asset.id),
          );
          if (movedAssets.length !== record.groupAssetIds.length) {
            throw new Error(
              "O grupo do veículo mudou; atualize antes de transferi-lo.",
            );
          }
          if (
            destinationAssets.some((asset) =>
              record.groupAssetIds.includes(asset.id),
            )
          ) {
            throw new Error(
              "A ficha destinatária já contém o identificador deste veículo.",
            );
          }
          nextRecord = acceptVehicleTransfer(
            record,
            campaign,
            this.userId,
            command.expectedVersion,
            now,
          );
          characterChanges = this.fundingChanges(
            nextRecord,
            nextRecord.costShares,
            movedAssets.find((asset) => asset.id === record.assetId)?.name ??
              record.assetId,
            participants,
          );
          characterChanges = this.mergeCharacterUpdates(characterChanges, [
            {
              userId: source.userId,
              characterId: source.id,
              updates: {
                assets: sourceAssets.filter(
                  (asset) => !record.groupAssetIds.includes(asset.id),
                ),
              },
            },
            {
              userId: destination.userId,
              characterId: destination.id,
              updates: { assets: [...destinationAssets, ...movedAssets] },
            },
          ]);
          break;
        }
        case "unregister": {
          if (record.owner.userId !== this.userId) {
            throw new Error(
              "Somente o proprietário pode remover este veículo do registro.",
            );
          }
          if (record.custody.kind === "member") {
            throw new Error(
              "Devolva o veículo antes de removê-lo da campanha.",
            );
          }
          const participants = await this.loadFundingCharacters(
            record,
            record.costShares,
          );
          const owner = participants.find(
            (character) =>
              character.userId === record.owner.userId &&
              character.id === record.owner.characterId,
          );
          const label = owner?.assets?.find(
            (asset) => asset.id === record.assetId,
          )?.name;
          if (!owner || !label)
            throw new Error("O veículo não existe mais na ficha proprietária.");
          characterChanges = this.fundingChanges(
            record,
            [],
            label,
            participants,
            true,
          );
          vehicles = vehicles.filter(
            (vehicle) => vehicle.assetId !== record.assetId,
          );
          campaign = {
            ...campaign,
            vehicleAssetIds: campaign.vehicleAssetIds.filter(
              (id) => id !== record.assetId,
            ),
          };
          break;
        }
      }
      if (command.type !== "unregister") vehicles[recordIndex] = nextRecord;
    }

    const nextState = [...state];
    nextState[campaignIndex] = {
      campaign,
      vehicles,
      powerPointGrants: entry.powerPointGrants,
    };
    this.commit(nextState, characterChanges);
    return this.getCampaign(campaignId);
  }

  private getEntry(campaignId: string): LocalCampaignRecord {
    const entry = readStore().find(
      (candidate) => candidate.campaign.id === campaignId,
    );
    if (!entry) throw new Error("Campanha não encontrada.");
    return entry;
  }

  private async getCharacter(userId: string, characterId: string) {
    const repository = new LocalCharacterRepository(userId);
    repository.refreshFromStorage();
    return repository.getCharacter(characterId);
  }

  private async loadFundingCharacters(
    record: CampaignVehicleRecord,
    shares: readonly VehicleCostShare[],
  ): Promise<CharacterDocument[]> {
    const keys = new Map<string, { userId: string; characterId: string }>();
    keys.set(`${record.owner.userId}/${record.owner.characterId}`, {
      userId: record.owner.userId,
      characterId: record.owner.characterId,
    });
    for (const share of [...record.costShares, ...shares]) {
      keys.set(`${share.userId}/${share.characterId}`, {
        userId: share.userId,
        characterId: share.characterId,
      });
    }
    const characters = await Promise.all(
      [...keys.values()].map((key) =>
        this.getCharacter(key.userId, key.characterId),
      ),
    );
    if (characters.some((character) => !character)) {
      throw new Error(
        "Um personagem ligado à divisão de custos não foi encontrado.",
      );
    }
    return characters as CharacterDocument[];
  }

  private fundingChanges(
    record: CampaignVehicleRecord,
    shares: readonly VehicleCostShare[],
    label: string,
    characters: readonly CharacterDocument[],
    remove = false,
  ) {
    return updateFunding(record, shares, label, characters, remove);
  }

  private mergeCharacterUpdates(
    first: Array<{
      userId: string;
      characterId: string;
      updates: Record<string, unknown>;
    }>,
    second: Array<{
      userId: string;
      characterId: string;
      updates: Record<string, unknown>;
    }>,
  ) {
    const changes = new Map<
      string,
      { userId: string; characterId: string; updates: Record<string, unknown> }
    >();
    for (const change of [...first, ...second]) {
      const key = `${change.userId}/${change.characterId}`;
      const prior = changes.get(key);
      changes.set(key, {
        ...change,
        updates: { ...prior?.updates, ...change.updates },
      });
    }
    return [...changes.values()];
  }

  private assertMemberHasNoVehicleResponsibilities(
    vehicles: readonly CampaignVehicleRecord[],
    userId: string,
  ) {
    if (
      vehicles.some(
        (record) =>
          record.owner.userId === userId ||
          (record.custody.kind === "member" &&
            record.custody.userId === userId) ||
          record.transferOffer?.recipientUserId === userId ||
          record.costShares.some((share) => share.userId === userId),
      )
    ) {
      throw new Error(
        "Resolva propriedade, custódia, transferência ou contribuição de veículos antes de remover o membro.",
      );
    }
  }

  private commit(
    state: readonly LocalCampaignRecord[],
    characterChanges: Array<{
      userId: string;
      characterId: string;
      updates: Record<string, unknown>;
    }>,
  ) {
    migrateLegacyPowerPointGrants(state);
    commitLocalCampaignTransaction({
      storageKey: CAMPAIGNS_STORAGE_KEY,
      campaignState: state,
      characterChanges: characterChanges as Array<{
        userId: string;
        characterId: string;
        updates: Partial<import("@/lib/types/character").CharacterData>;
      }>,
    });
  }
}
