import { assertCurrentStructuredVehicleFunding, isStructuredVehicleAsset } from "@/modules/vehicle-sharing/domain/structured-vehicle-funding";
import { getStructuredVehicleFundingIssue } from "@/modules/character-assets/domain/vehicle-construction";
import { assertTableAccess } from "@/app/api/encounters/private-table-access";
import { assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type {
  DocumentData,
  DocumentReference,
  Firestore,
  Transaction,
} from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import type { CampaignVehicleFundingRecord } from "@/modules/campaigns";
import {
  campaignDocument,
  campaignFromDocument,
  loadCampaignDetail,
  publicCampaign,
  requestObject,
  requiredString,
  requiredVersion,
  requireCampaignAdministrator,
  requireCampaignMember,
  vehicleFromDocument,
  verifyCampaignRequest,
} from "../../campaign-api";
import {
  calculateAlternateVehicleGroupEquipmentCost,
  createCampaignVehicleRecord,
  createVehicleTransferOffer,
  lendCampaignVehicle,
  returnCampaignVehicle,
  setCampaignVehicleCostShares,
  setCampaignVehicleRemoteControl,
  acceptVehicleTransfer,
  validateVehicleCostShares,
} from "@/modules/vehicle-sharing";
import { getAlternateVehicleGroup } from "@/modules/character-assets";
import type { CharacterAsset } from "@/modules/character-assets";
import { deployCampaignRemoteVehicle } from "@/app/api/encounters/campaign-remote-vehicle";
import { mapStoredEncounter } from "@/app/api/encounters/encounter-document";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ campaignId: string }>;
}

interface CharacterState {
  userId: string;
  characterId: string;
  reference: DocumentReference;
  data: DocumentData;
}

function statusFor(cause: unknown): number {
  const message = cause instanceof Error ? cause.message : "";
  if (message.includes("Somente") || message.includes("Apenas membros"))
    return 403;
  if (message.includes("mudou") || message.includes("Atualize")) return 409;
  return 400;
}

function vehicleAssetFromBody(value: unknown): string {
  return requiredString(value, "O identificador do veículo");
}

function parseShares(value: unknown) {
  if (!Array.isArray(value))
    throw new Error("Informe a divisão dos pontos de Equipment.");
  return value.map((entry) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      throw new Error("Uma contribuição de Equipment está inválida.");
    }
    const share = entry as Record<string, unknown>;
    if (typeof share.equipmentPoints !== "number") {
      throw new Error(
        "Cada contribuição deve informar pontos inteiros de Equipment.",
      );
    }
    return {
      userId: requiredString(share.userId, "O membro contribuinte"),
      characterId: requiredString(
        share.characterId,
        "O personagem contribuinte",
      ),
      equipmentPoints: share.equipmentPoints,
    };
  });
}

function fundingEntries(data: DocumentData): CampaignVehicleFundingRecord[] {
  if (!Array.isArray(data.campaignVehicleFunding)) return [];
  return data.campaignVehicleFunding.filter(
    (entry: unknown): entry is CampaignVehicleFundingRecord =>
      typeof entry === "object" && entry !== null,
  );
}

function fundingForRecord(
  record: ReturnType<typeof vehicleFromDocument>,
  shares: typeof record.costShares,
  ownerLabel: string,
): Map<string, CampaignVehicleFundingRecord[]> {
  const byCharacter = new Map<string, CampaignVehicleFundingRecord[]>();
  const add = (
    userId: string,
    characterId: string,
    role: CampaignVehicleFundingRecord["role"],
    contributionPoints: number,
  ) => {
    const key = `${userId}/${characterId}`;
    const entries = byCharacter.get(key) ?? [];
    entries.push({
      campaignId: record.campaignId,
      vehicleAssetId: record.assetId,
      groupAssetIds: record.groupAssetIds,
      vehicleName: ownerLabel,
      canonicalEquipmentCost: record.equipmentCost,
      contributionPoints,
      ownerUserId: record.owner.userId,
      ownerCharacterId: record.owner.characterId,
      role,
    });
    byCharacter.set(key, entries);
  };

  const ownerShare = shares.find(
    (share) =>
      share.userId === record.owner.userId &&
      share.characterId === record.owner.characterId,
  );
  add(
    record.owner.userId,
    record.owner.characterId,
    "owner",
    ownerShare?.equipmentPoints ?? 0,
  );
  for (const share of shares) {
    if (
      share.userId === record.owner.userId &&
      share.characterId === record.owner.characterId
    ) {
      continue;
    }
    if (share.equipmentPoints > 0) {
      add(
        share.userId,
        share.characterId,
        "contributor",
        share.equipmentPoints,
      );
    }
  }
  return byCharacter;
}

function characterReferences(
  db: Firestore,
  keys: readonly { userId: string; characterId: string }[],
) {
  const unique = new Map<string, { userId: string; characterId: string }>();
  for (const key of keys) unique.set(`${key.userId}/${key.characterId}`, key);
  return [...unique.values()].map((key) => ({
    ...key,
    reference: db
      .collection("users")
      .doc(key.userId)
      .collection("characters")
      .doc(key.characterId),
  }));
}

async function loadCharacterStates(
  transaction: Transaction,
  refs: ReturnType<typeof characterReferences>,
): Promise<Map<string, CharacterState>> {
  const states = new Map<string, CharacterState>();
  for (const entry of refs) {
    const snapshot = await transaction.get(entry.reference);
    if (!snapshot.exists) {
      throw new Error("Um personagem ligado ao veículo não foi encontrado.");
    }
    const data = snapshot.data()!;
    if (data.userId !== entry.userId) {
      throw new Error("Um personagem não pertence ao membro informado.");
    }
    states.set(`${entry.userId}/${entry.characterId}`, {
      ...entry,
      data,
    });
  }
  return states;
}

function writeFundingUpdates(
  transaction: Transaction,
  states: Map<string, CharacterState>,
  record: ReturnType<typeof vehicleFromDocument>,
  nextShares: typeof record.costShares,
  label: string,
  removeRecord = false,
) {
  const replacement = removeRecord
    ? new Map<string, CampaignVehicleFundingRecord[]>()
    : fundingForRecord(record, nextShares, label);
  const marker = `${record.campaignId}/${record.assetId}`;
  for (const [key, state] of states) {
    const retained = fundingEntries(state.data).filter(
      (entry) => entry.headquarters !== undefined || `${entry.campaignId}/${entry.vehicleAssetId}` !== marker,
    );
    const entries = [...retained, ...(replacement.get(key) ?? [])];
    transaction.update(state.reference, {
      campaignVehicleFunding: entries,
      updatedAt: new Date(),
      version: Number(state.data.version ?? 0) + 1,
    });
  }
}

function baseAndGroupAssets(
  assets: readonly CharacterAsset[],
  selectedAssetId: string,
) {
  const selected = assets.find((asset) => asset.id === selectedAssetId);
  if (
    !selected ||
    selected.kind !== "equipment" ||
    selected.profile?.kind !== "vehicle"
  ) {
    throw new Error("O veículo precisa existir na ficha do proprietário.");
  }
  const group = getAlternateVehicleGroup(assets, selectedAssetId);
  if (
    !group &&
    (selected.alternateVehicle ||
      assets.some(
        (asset) => asset.alternateVehicle?.baseVehicleAssetId === selected.id,
      ))
  ) {
    throw new Error("O grupo de veículos alternativos está inválido.");
  }
  const base = group?.baseVehicle ?? selected;
  const vehicles = group?.vehicles ?? [selected];
  for (const item of vehicles) {
    const issue = getStructuredVehicleFundingIssue(item);
    if (issue) throw new Error(issue);
  }
  if (base.alternateVehicle) {
    throw new Error(
      "Um grupo de veículos alternativos precisa começar pelo veículo-base.",
    );
  }
  const alternateCosts = vehicles
    .filter((asset) => asset.id !== base.id)
    .map((asset) => {
      if (!asset.alternateVehicle) {
        throw new Error(
          "O grupo contém um veículo alternativo sem custo normal registrado.",
        );
      }
      return asset.alternateVehicle.fullPointCost;
    });
  return {
    base,
    vehicles,
    equipmentCost: calculateAlternateVehicleGroupEquipmentCost(
      base.pointCost,
      alternateCosts,
    ),
  };
}

export async function POST(request: Request, context: RouteContext) {
  const actor = await verifyCampaignRequest(request);
  if (!actor) {
    return NextResponse.json(
      { message: "Autenticação necessária." },
      { status: 401 },
    );
  }
  const { campaignId } = await context.params;
  try {
    const body = await requestObject(request);
    const type = requiredString(body.type, "O tipo de operação");
    const db = getAdminDb();
    const campaignRef = db.collection("campaigns").doc(campaignId);

    if (type === "register") {
      const characterId = requiredString(
        body.characterId,
        "O personagem proprietário",
      );
      const assetId = vehicleAssetFromBody(body.assetId);
      const characterRef = db
        .collection("users")
        .doc(actor.uid)
        .collection("characters")
        .doc(characterId);
      await db.runTransaction(async (transaction) => {
        await assertAccountNotUnderErasure(db, actor.uid, transaction);
        const [currentCampaignSnapshot, characterSnapshot] = await Promise.all([
          transaction.get(campaignRef),
          transaction.get(characterRef),
        ]);
        if (!currentCampaignSnapshot.exists)
          throw new Error("Campanha não encontrada.");
        if (
          !characterSnapshot.exists ||
          characterSnapshot.data()?.userId !== actor.uid
        ) {
          throw new Error(
            "O personagem proprietário não pertence ao usuário autenticado.",
          );
        }
        const currentCampaign = campaignFromDocument(
          currentCampaignSnapshot.id,
          currentCampaignSnapshot.data()!,
        );
        requireCampaignMember(currentCampaign, actor.uid);
        const member = currentCampaign.members.find(
          (entry) => entry.userId === actor.uid,
        );
        if (!member?.characterIds.includes(characterId)) {
          throw new Error(
            "Vincule o personagem à campanha antes de registrar seus veículos.",
          );
        }
        const character = mapFirestoreToCharacter(
          characterSnapshot.id,
          characterSnapshot.data()!,
        );
        const group = baseAndGroupAssets(character.assets ?? [], assetId);
        const registryRef = db.collection("vehicleRegistry").doc(group.base.id);
        const registrationSnapshot = await transaction.get(registryRef);
        if (registrationSnapshot.exists) {
          throw new Error("Este veículo já está registrado em uma campanha.");
        }
        const record = createCampaignVehicleRecord({
          campaign: currentCampaign,
          asset: group.base,
          ownerUserId: actor.uid,
          ownerCharacterId: characterId,
          groupAssetIds: group.vehicles.map((asset) => asset.id),
          ...(group.vehicles.some(isStructuredVehicleAsset) ? { constructionPricingVersion: 1 as const } : {}),
          equipmentCost: group.equipmentCost,
        });
        const nextCampaign = {
          ...currentCampaign,
          vehicleAssetIds: [
            ...new Set([...currentCampaign.vehicleAssetIds, record.assetId]),
          ],
          version: currentCampaign.version + 1,
          updatedAt: new Date(),
        };
        transaction.create(registryRef, record);
        transaction.set(campaignRef, campaignDocument(nextCampaign));
        const currentFunding = fundingEntries(characterSnapshot.data()!);
        const nextFunding =
          fundingForRecord(record, record.costShares, group.base.name).get(
            `${actor.uid}/${characterId}`,
          ) ?? [];
        transaction.update(characterRef, {
          campaignVehicleFunding: [
            ...currentFunding.filter(
              (entry) =>
                !(
                  entry.headquarters === undefined &&
                  entry.campaignId === campaignId &&
                  entry.vehicleAssetId === record.assetId
                ),
            ),
            ...nextFunding,
          ],
          version: Number(characterSnapshot.data()?.version ?? 0) + 1,
          updatedAt: new Date(),
        });
      });
    } else {
      const assetId = vehicleAssetFromBody(body.assetId);
      const recordRef = db.collection("vehicleRegistry").doc(assetId);
      const preliminaryCampaign = await campaignRef.get();
      if (!preliminaryCampaign.exists)
        throw new Error("Campanha não encontrada.");
      const preliminary = campaignFromDocument(
        preliminaryCampaign.id,
        preliminaryCampaign.data()!,
      );
      requireCampaignMember(preliminary, actor.uid);

      await db.runTransaction(async (transaction) => {
        await assertAccountNotUnderErasure(db, actor.uid, transaction);
        const [campaignSnapshot, recordSnapshot] = await Promise.all([
          transaction.get(campaignRef),
          transaction.get(recordRef),
        ]);
        if (!campaignSnapshot.exists)
          throw new Error("Campanha não encontrada.");
        if (!recordSnapshot.exists)
          throw new Error("O veículo não está registrado nesta campanha.");
        const campaign = campaignFromDocument(
          campaignSnapshot.id,
          campaignSnapshot.data()!,
        );
        const record = vehicleFromDocument(recordSnapshot.data()!);
        requireCampaignMember(campaign, actor.uid);
        if (record.campaignId !== campaignId) {
          throw new Error("O veículo não está registrado nesta campanha.");
        }
        let nextRecord = record;
        let nextCampaign = {
          ...campaign,
          version: campaign.version + 1,
          updatedAt: new Date(),
        };
        const now = new Date();

        switch (type) {
          case "set-remote-control": {
            requireCampaignAdministrator(campaign, actor.uid);
            const expectedVersion = requiredVersion(body.expectedVersion);
            let selection: {
              vehicle: CharacterAsset;
              sessionId: string;
            } | null = null;
            let deployment:
              | {
                  encounterId: string;
                  asset: CharacterAsset;
                  owner: ReturnType<typeof mapFirestoreToCharacter>;
                  position: { x: number; y: number };
                }
              | undefined;
            if (body.selection !== null) {
              if (
                !body.selection ||
                typeof body.selection !== "object" ||
                Array.isArray(body.selection)
              ) {
                throw new Error("Selecione o veículo e a sessão.");
              }
              const input = body.selection as Record<string, unknown>;
              const selectedAssetId = vehicleAssetFromBody(
                input.vehicleAssetId,
              );
              const sessionId = requiredString(input.sessionId, "A sessão");
              const states = await loadCharacterStates(
                transaction,
                characterReferences(db, [record.owner]),
              );
              const owner = states.get(
                `${record.owner.userId}/${record.owner.characterId}`,
              )!;
              const character = mapFirestoreToCharacter(
                owner.characterId,
                owner.data,
              );
              const vehicle = character.assets?.find(
                ({ id }) => id === selectedAssetId,
              );
              if (!vehicle)
                throw new Error("O veículo não existe na ficha proprietária.");
              assertCurrentStructuredVehicleFunding(character.assets ?? [], record);
              selection = { vehicle, sessionId };
              if (input.initialPosition !== undefined) {
                const position = input.initialPosition as {
                  x: number;
                  y: number;
                } | null;
                if (
                  !position ||
                  !Number.isSafeInteger(position.x) ||
                  !Number.isSafeInteger(position.y)
                ) {
                  throw new Error(
                    "Informe coordenadas inteiras válidas para o veículo.",
                  );
                }
                if (!/^[a-zA-Z0-9_-]{1,120}$/.test(sessionId)) {
                  throw new Error("Informe o identificador do encontro.");
                }
                if (!actor.isAdministrator) {
                  throw new Error(
                    "Somente o administrador do encontro pode posicionar o veículo remoto.",
                  );
                }
                deployment = {
                  encounterId: sessionId,
                  asset: vehicle,
                  owner: character,
                  position,
                };
              }
            }
            nextRecord = setCampaignVehicleRemoteControl({
              campaign,
              record,
              administratorId: actor.uid,
              expectedVersion,
              selection,
              now,
            });
            if (deployment) {
              const { encounterId, asset, owner, position } = deployment;
              const encounterRef = db.collection("encounters").doc(encounterId);
              const encounterSnapshot = await transaction.get(encounterRef);
              if (!encounterSnapshot.exists)
                throw new Error("Encontro não encontrado.");
              await assertTableAccess(db, transaction, encounterSnapshot.data(), actor, () => new Error("Encontro não encontrado."), true);
              const encounter = mapStoredEncounter(
                encounterSnapshot.id,
                encounterSnapshot.data()!,
              );
              const projection = await deployCampaignRemoteVehicle({
                encounter,
                record: nextRecord,
                asset,
                owner,
                administratorId: actor.uid,
                position,
              });
              transaction.update(encounterRef, {
                ...projection,
                version: encounter.version + 1,
                updatedAt: now,
              });
            }
            break;
          }
          case "lend": {
            if (requiredVersion(body.expectedVersion) !== record.version) {
              throw new Error(
                "O veículo mudou; atualize antes de emprestá-lo.",
              );
            }
            nextRecord = lendCampaignVehicle(
              record,
              campaign,
              actor.uid,
              {
                userId: requiredString(
                  body.custodianUserId,
                  "O membro custodiante",
                ),
                characterId: requiredString(
                  body.custodianCharacterId,
                  "O personagem custodiante",
                ),
              },
              now,
            );
            break;
          }
          case "return":
            if (requiredVersion(body.expectedVersion) !== record.version) {
              throw new Error("O veículo mudou; atualize antes de devolvê-lo.");
            }
            nextRecord = returnCampaignVehicle(
              record,
              campaign,
              actor.uid,
              now,
            );
            break;
          case "cost-shares": {
            const expectedVersion = requiredVersion(body.expectedVersion);
            const shares = parseShares(body.shares);
            if (expectedVersion !== record.version) {
              throw new Error(
                "O veículo mudou; atualize antes de salvar a divisão.",
              );
            }
            const valid = validateVehicleCostShares(
              shares,
              record.equipmentCost,
              campaign.members.map((member) => member.userId),
            );
            if (!valid.valid)
              throw new Error(valid.reason ?? "Divisão de Equipment inválida.");
            const keys = [
              {
                userId: record.owner.userId,
                characterId: record.owner.characterId,
              },
              ...record.costShares,
              ...shares,
            ];
            const refs = characterReferences(db, keys);
            const states = await loadCharacterStates(transaction, refs);
            const ownerState = states.get(
              `${record.owner.userId}/${record.owner.characterId}`,
            );
            const ownerAssets = Array.isArray(ownerState?.data.assets)
              ? ownerState.data.assets as CharacterAsset[] : [];
            assertCurrentStructuredVehicleFunding(ownerAssets, record);
            const ownerAsset = ownerAssets.find((asset) => asset.id === record.assetId);
            if (!ownerAsset)
              throw new Error(
                "O veículo não existe mais na ficha proprietária.",
              );
            nextRecord = setCampaignVehicleCostShares(
              record,
              campaign,
              actor.uid,
              shares,
              expectedVersion,
              now,
            );
            writeFundingUpdates(
              transaction,
              states,
              nextRecord,
              shares,
              ownerAsset.name,
            );
            break;
          }
          case "offer-transfer": {
            if (requiredVersion(body.expectedVersion) !== record.version) {
              throw new Error(
                "O veículo mudou; atualize antes de transferi-lo.",
              );
            }
            nextRecord = createVehicleTransferOffer(
              record,
              campaign,
              actor.uid,
              {
                userId: requiredString(
                  body.recipientUserId,
                  "O novo proprietário",
                ),
                characterId: requiredString(
                  body.recipientCharacterId,
                  "A ficha destinatária",
                ),
              },
              randomUUID(),
              new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
              now,
            );
            break;
          }
          case "accept-transfer": {
            const expectedVersion = requiredVersion(body.expectedVersion);
            if (expectedVersion !== record.version) {
              throw new Error(
                "O veículo mudou; atualize antes de aceitar a transferência.",
              );
            }
            const offer = record.transferOffer;
            if (!offer)
              throw new Error("Não existe transferência aguardando aceite.");
            const refs = characterReferences(db, [
              {
                userId: record.owner.userId,
                characterId: record.owner.characterId,
              },
              {
                userId: offer.recipientUserId,
                characterId: offer.recipientCharacterId,
              },
              ...record.costShares,
            ]);
            const states = await loadCharacterStates(transaction, refs);
            const source = states.get(
              `${record.owner.userId}/${record.owner.characterId}`,
            );
            const destination = states.get(
              `${offer.recipientUserId}/${offer.recipientCharacterId}`,
            );
            if (!source || !destination) {
              throw new Error(
                "As fichas da transferência não puderam ser resolvidas.",
              );
            }
            const sourceAssets = Array.isArray(source.data.assets)
              ? (source.data.assets as CharacterAsset[])
              : [];
            const destinationAssets = Array.isArray(destination.data.assets)
              ? (destination.data.assets as CharacterAsset[])
              : [];
            assertCurrentStructuredVehicleFunding(sourceAssets, record);
            const movingAssets = sourceAssets.filter((asset) =>
              record.groupAssetIds.includes(asset.id),
            );
            if (movingAssets.length !== record.groupAssetIds.length) {
              throw new Error(
                "O grupo do veículo mudou; atualize a campanha antes de transferi-lo.",
              );
            }
            if (
              destinationAssets.some((asset) =>
                record.groupAssetIds.includes(asset.id),
              )
            ) {
              throw new Error(
                "A ficha destinatária já contém um veículo com o mesmo identificador.",
              );
            }
            nextRecord = acceptVehicleTransfer(
              record,
              campaign,
              actor.uid,
              expectedVersion,
              now,
            );
            transaction.update(source.reference, {
              assets: sourceAssets.filter(
                (asset) => !record.groupAssetIds.includes(asset.id),
              ),
              version: Number(source.data.version ?? 0) + 1,
              updatedAt: now,
            });
            transaction.update(destination.reference, {
              assets: [...destinationAssets, ...movingAssets],
              version: Number(destination.data.version ?? 0) + 1,
              updatedAt: now,
            });
            writeFundingUpdates(
              transaction,
              states,
              nextRecord,
              nextRecord.costShares,
              movingAssets.find((asset) => asset.id === record.assetId)?.name ??
                record.assetId,
            );
            break;
          }
          case "unregister": {
            if (requiredVersion(body.expectedVersion) !== record.version) {
              throw new Error(
                "O veículo mudou; atualize antes de removê-lo da campanha.",
              );
            }
            if (record.owner.userId !== actor.uid) {
              throw new Error(
                "Somente o proprietário pode remover este veículo do registro.",
              );
            }
            if (record.custody.kind === "member") {
              throw new Error(
                "Devolva o veículo antes de removê-lo da campanha.",
              );
            }
            const refs = characterReferences(db, [
              {
                userId: record.owner.userId,
                characterId: record.owner.characterId,
              },
              ...record.costShares,
            ]);
            const states = await loadCharacterStates(transaction, refs);
            const ownerState = states.get(
              `${record.owner.userId}/${record.owner.characterId}`,
            );
            const ownerAsset = (
              Array.isArray(ownerState?.data.assets)
                ? (ownerState.data.assets as CharacterAsset[])
                : []
            ).find((asset) => asset.id === record.assetId);
            if (!ownerAsset)
              throw new Error(
                "O veículo não existe mais na ficha proprietária.",
              );
            writeFundingUpdates(
              transaction,
              states,
              record,
              [],
              ownerAsset.name,
              true,
            );
            nextCampaign = {
              ...nextCampaign,
              vehicleAssetIds: campaign.vehicleAssetIds.filter(
                (id) => id !== record.assetId,
              ),
            };
            transaction.delete(recordRef);
            break;
          }
          default:
            throw new Error("Operação de veículo desconhecida.");
        }

        if (type !== "unregister") transaction.set(recordRef, nextRecord);
        transaction.set(campaignRef, campaignDocument(nextCampaign));
      });
    }

    const campaignSnapshot = await campaignRef.get();
    if (!campaignSnapshot.exists) throw new Error("Campanha não encontrada.");
    const campaign = campaignFromDocument(
      campaignSnapshot.id,
      campaignSnapshot.data()!,
    );
    const detail = await loadCampaignDetail(db, campaign);
    return NextResponse.json({
      campaign: publicCampaign(detail.campaign),
      vehicles: detail.vehicles,
    });
  } catch (cause) {
    const status = statusFor(cause);
    return NextResponse.json(
      {
        message:
          cause instanceof Error ? cause.message : "Solicitação inválida.",
      },
      { status },
    );
  }
}
