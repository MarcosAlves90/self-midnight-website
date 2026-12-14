import type { DocumentData, Firestore } from "firebase-admin/firestore";
import { createHash } from "node:crypto";
import { verifyIdToken } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import type {
  Campaign,
  CampaignInvitation,
  CampaignPowerPointGrant,
} from "@/modules/campaigns";
import {
  parseCampaignVehicleRemoteControl,
  type CampaignVehicleRecord,
} from "@/modules/vehicle-sharing";
import type { CampaignDetail } from "@/services/repository/campaign-repo";

export interface CampaignActor {
  uid: string;
  isAdministrator: boolean;
}

export async function verifyCampaignRequest(
  request: Request,
): Promise<CampaignActor | null> {
  const header = request.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  if (!token) return null;
  try {
    const decoded = await verifyIdToken(token);
    return { uid: decoded.uid, isAdministrator: decoded.admin === true };
  } catch {
    return null;
  }
}

export async function requestObject(
  request: Request,
): Promise<Record<string, unknown>> {
  const value: unknown = await request.json();
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("O corpo da solicitação precisa ser um objeto.");
  }
  return value as Record<string, unknown>;
}

export function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${field} é obrigatório.`);
  }
  return value.trim();
}

export function requiredVersion(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new Error("Atualize a campanha antes de repetir esta operação.");
  }
  return value;
}

export function parseDate(value: unknown, fallback = new Date(0)): Date {
  if (value instanceof Date) return value;
  if (value && typeof value === "object" && "toDate" in value) {
    const toDate = (value as { toDate?: unknown }).toDate;
    if (typeof toDate === "function") {
      const parsed = toDate.call(value);
      if (parsed instanceof Date) return parsed;
    }
  }
  const parsed = new Date(String(value));
  return Number.isFinite(parsed.getTime()) ? parsed : fallback;
}

export function campaignFromDocument(id: string, data: DocumentData): Campaign {
  const members = Array.isArray(data.members) ? data.members : [];
  const invitations = Array.isArray(data.invitations) ? data.invitations : [];
  return {
    id,
    name: typeof data.name === "string" ? data.name : "Campanha sem nome",
    ownerUserId: typeof data.ownerUserId === "string" ? data.ownerUserId : "",
    members: members
      .filter(
        (value: unknown): value is Record<string, unknown> =>
          typeof value === "object" && value !== null && !Array.isArray(value),
      )
      .map((value: Record<string, unknown>) => ({
        userId: String(value.userId ?? ""),
        role: value.role === "administrator" ? "administrator" : "member",
        characterIds: Array.isArray(value.characterIds)
          ? value.characterIds.filter(
              (entry): entry is string => typeof entry === "string",
            )
          : [],
        joinedAt: parseDate(value.joinedAt),
      })),
    invitations: invitations
      .filter(
        (value: unknown): value is Record<string, unknown> =>
          typeof value === "object" && value !== null && !Array.isArray(value),
      )
      .map((value: Record<string, unknown>) => ({
        id: String(value.id ?? ""),
        createdBy: String(value.createdBy ?? ""),
        tokenHash: String(value.tokenHash ?? ""),
        createdAt: parseDate(value.createdAt),
        expiresAt: parseDate(value.expiresAt),
        ...(value.revokedAt ? { revokedAt: parseDate(value.revokedAt) } : {}),
        ...(value.acceptedBy ? { acceptedBy: String(value.acceptedBy) } : {}),
        ...(value.acceptedAt
          ? { acceptedAt: parseDate(value.acceptedAt) }
          : {}),
        ...(value.declinedBy ? { declinedBy: String(value.declinedBy) } : {}),
        ...(value.declinedAt
          ? { declinedAt: parseDate(value.declinedAt) }
          : {}),
      })),
    vehicleAssetIds: Array.isArray(data.vehicleAssetIds)
      ? data.vehicleAssetIds.filter(
          (entry: unknown): entry is string => typeof entry === "string",
        )
      : [],
    version:
      Number.isInteger(data.version) && data.version > 0 ? data.version : 1,
    createdAt: parseDate(data.createdAt),
    updatedAt: parseDate(data.updatedAt),
  };
}

export function publicCampaign(campaign: Campaign): Omit<
  Campaign,
  "invitations"
> & {
  invitations: Omit<CampaignInvitation, "tokenHash">[];
} {
  return {
    ...campaign,
    invitations: campaign.invitations.map(
      ({ tokenHash: _tokenHash, ...invitation }) => invitation,
    ),
  };
}

export function campaignDocument(campaign: Campaign) {
  return {
    ...campaign,
    memberUserIds: campaign.members.map((member) => member.userId),
  };
}

export function vehicleFromDocument(data: DocumentData): CampaignVehicleRecord {
  const remoteControl = parseCampaignVehicleRemoteControl(data.remoteControl);
  const custody =
    typeof data.custody === "object" && data.custody !== null
      ? (data.custody as Record<string, unknown>)
      : { kind: "campaign-storage" };
  const transferOffer =
    typeof data.transferOffer === "object" && data.transferOffer !== null
      ? (data.transferOffer as Record<string, unknown>)
      : undefined;
  return {
    campaignId: String(data.campaignId ?? ""),
    assetId: String(data.assetId ?? ""),
    ...(remoteControl ? { remoteControl } : {}),
    groupAssetIds: Array.isArray(data.groupAssetIds)
      ? data.groupAssetIds.filter(
          (entry: unknown): entry is string => typeof entry === "string",
        )
      : [String(data.assetId ?? "")],
    owner: {
      userId: String(
        (data.owner as Record<string, unknown> | undefined)?.userId ?? "",
      ),
      characterId: String(
        (data.owner as Record<string, unknown> | undefined)?.characterId ?? "",
      ),
    },
    custody:
      custody.kind === "member"
        ? {
            kind: "member",
            userId: String(custody.userId ?? ""),
            characterId: String(custody.characterId ?? ""),
            since: parseDate(custody.since),
          }
        : { kind: "campaign-storage" },
    equipmentCost: Number(data.equipmentCost ?? 0),
    ...(data.constructionPricingVersion === 1 ? { constructionPricingVersion: 1 as const } : {}),
    costShares: Array.isArray(data.costShares)
      ? data.costShares.map((value: Record<string, unknown>) => ({
          userId: String(value.userId ?? ""),
          characterId: String(value.characterId ?? ""),
          equipmentPoints: Number(value.equipmentPoints ?? 0),
        }))
      : [],
    version:
      Number.isInteger(data.version) && data.version > 0 ? data.version : 1,
    ...(transferOffer
      ? {
          transferOffer: {
            id: String(transferOffer.id ?? ""),
            fromUserId: String(transferOffer.fromUserId ?? ""),
            fromCharacterId: String(transferOffer.fromCharacterId ?? ""),
            recipientUserId: String(transferOffer.recipientUserId ?? ""),
            recipientCharacterId: String(
              transferOffer.recipientCharacterId ?? "",
            ),
            offeredAt: parseDate(transferOffer.offeredAt),
            expiresAt: parseDate(transferOffer.expiresAt),
          },
        }
      : {}),
    transferHistory: Array.isArray(data.transferHistory)
      ? data.transferHistory.map((value: Record<string, unknown>) => ({
          fromUserId: String(value.fromUserId ?? ""),
          fromCharacterId: String(value.fromCharacterId ?? ""),
          toUserId: String(value.toUserId ?? ""),
          toCharacterId: String(value.toCharacterId ?? ""),
          transferredAt: parseDate(value.transferredAt),
        }))
      : [],
    createdAt: parseDate(data.createdAt),
    updatedAt: parseDate(data.updatedAt),
  };
}

export function requireCampaignMember(
  campaign: Campaign,
  userId: string,
): void {
  if (!campaign.members.some((member) => member.userId === userId)) {
    throw new Error(
      "Apenas membros da campanha podem consultar ou alterar esses dados.",
    );
  }
}

export function requireCampaignAdministrator(
  campaign: Campaign,
  userId: string,
): void {
  if (
    !campaign.members.some(
      (member) => member.userId === userId && member.role === "administrator",
    )
  ) {
    throw new Error(
      "Somente um administrador pode gerenciar membros e convites.",
    );
  }
}

export async function loadCampaignDetail(
  db: Firestore,
  campaign: Campaign,
): Promise<CampaignDetail> {
  const records = await db
    .collection("vehicleRegistry")
    .where("campaignId", "==", campaign.id)
    .get();
  const vehicles = await Promise.all(
    records.docs.map(async (document) => {
      const record = vehicleFromDocument(document.data());
      const characterSnapshot = await db
        .collection("users")
        .doc(record.owner.userId)
        .collection("characters")
        .doc(record.owner.characterId)
        .get();
      if (!characterSnapshot.exists) return { record, assets: [] };
      const character = mapFirestoreToCharacter(
        characterSnapshot.id,
        characterSnapshot.data()!,
      );
      return {
        record,
        assets: (character.assets ?? []).filter((asset) =>
          record.groupAssetIds.includes(asset.id),
        ),
      };
    }),
  );
  const grantSnapshots = await db
    .collection("campaigns")
    .doc(campaign.id)
    .collection("powerPointGrants")
    .orderBy("createdAt", "desc")
    .get();
  const powerPointGrants: CampaignPowerPointGrant[] =
    grantSnapshots.docs.flatMap((document) => {
      const value = document.data();
      if (
        !Number.isSafeInteger(value.amount) ||
        Number(value.amount) <= 0 ||
        typeof value.source !== "string" ||
        typeof value.reason !== "string" ||
        typeof value.createdBy !== "string" ||
        !Array.isArray(value.recipients)
      )
        return [];
      const recipients = value.recipients.flatMap((recipient: unknown) => {
        if (typeof recipient !== "object" || recipient === null) return [];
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
      if (!recipients.length) return [];
      return [
        {
          id: document.id,
          campaignId: campaign.id,
          amount: Number(value.amount),
          source: value.source,
          reason: value.reason,
          createdBy: value.createdBy,
          createdAt: parseDate(value.createdAt),
          recipients,
        },
      ];
    });
  return { campaign, vehicles, powerPointGrants };
}

export function invitationTokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
