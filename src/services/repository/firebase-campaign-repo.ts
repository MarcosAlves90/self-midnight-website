"use client";
import { campaignInvitationPath } from "@/lib/campaign-route";

import { getClientAuth } from "@/lib/firebase-auth";
import type { Campaign, CampaignPowerPointGrant } from "@/modules/campaigns";
import type {
  CampaignCommand,
  CampaignDetail,
  CampaignRepository,
  CampaignPowerPointGrantCommand,
  CampaignVehicleCommand,
} from "./campaign-repo";

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("A resposta da campanha está inválida.");
  }
  return value as Record<string, unknown>;
}

function date(value: unknown): Date {
  const parsed = value instanceof Date ? value : new Date(String(value));
  if (!Number.isFinite(parsed.getTime())) {
    throw new Error("A resposta da campanha contém uma data inválida.");
  }
  return parsed;
}

function campaignFrom(value: unknown): Campaign {
  const raw = asRecord(value);
  const members = Array.isArray(raw.members) ? raw.members : [];
  const invitations = Array.isArray(raw.invitations) ? raw.invitations : [];
  return {
    ...(raw as unknown as Campaign),
    members: members.map((value) => {
      const member = asRecord(value);
      return {
        userId: String(member.userId),
        role: member.role === "administrator" ? "administrator" : "member",
        characterIds: Array.isArray(member.characterIds)
          ? member.characterIds.map(String)
          : [],
        joinedAt: date(member.joinedAt),
      };
    }),
    invitations: invitations.map((value) => {
      const invitation = asRecord(value);
      return {
        ...(invitation as unknown as Campaign["invitations"][number]),
        createdAt: date(invitation.createdAt),
        expiresAt: date(invitation.expiresAt),
        ...(invitation.revokedAt
          ? { revokedAt: date(invitation.revokedAt) }
          : {}),
        ...(invitation.acceptedAt
          ? { acceptedAt: date(invitation.acceptedAt) }
          : {}),
        ...(invitation.declinedAt
          ? { declinedAt: date(invitation.declinedAt) }
          : {}),
      };
    }),
    createdAt: date(raw.createdAt),
    updatedAt: date(raw.updatedAt),
  };
}

function detailFrom(value: unknown): CampaignDetail {
  const raw = asRecord(value);
  const vehicles = Array.isArray(raw.vehicles) ? raw.vehicles : [];
  return {
    campaign: campaignFrom(raw.campaign),
    vehicles: vehicles.map((value) => {
      const vehicle = asRecord(value);
      const record = asRecord(vehicle.record);
      const custody = asRecord(record.custody);
      const transferOffer =
        record.transferOffer && typeof record.transferOffer === "object"
          ? asRecord(record.transferOffer)
          : undefined;
      const transferHistory = Array.isArray(record.transferHistory)
        ? record.transferHistory
        : [];
      return {
        record: {
          ...(record as unknown as CampaignDetail["vehicles"][number]["record"]),
          custody:
            custody.kind === "member"
              ? {
                  kind: "member",
                  userId: String(custody.userId),
                  characterId: String(custody.characterId),
                  since: date(custody.since),
                }
              : { kind: "campaign-storage" },
          createdAt: date(record.createdAt),
          updatedAt: date(record.updatedAt),
          ...(transferOffer
            ? {
                transferOffer: {
                  id: String(transferOffer.id),
                  fromUserId: String(transferOffer.fromUserId),
                  fromCharacterId: String(transferOffer.fromCharacterId),
                  recipientUserId: String(transferOffer.recipientUserId),
                  recipientCharacterId: String(
                    transferOffer.recipientCharacterId,
                  ),
                  offeredAt: date(transferOffer.offeredAt),
                  expiresAt: date(transferOffer.expiresAt),
                },
              }
            : {}),
          transferHistory: transferHistory.map((entry) => {
            const transfer = asRecord(entry);
            return {
              fromUserId: String(transfer.fromUserId),
              fromCharacterId: String(transfer.fromCharacterId),
              toUserId: String(transfer.toUserId),
              toCharacterId: String(transfer.toCharacterId),
              transferredAt: date(transfer.transferredAt),
            };
          }),
        },
        assets: Array.isArray(vehicle.assets)
          ? (vehicle.assets as CampaignDetail["vehicles"][number]["assets"])
          : [],
      };
    }),
    powerPointGrants: Array.isArray(raw.powerPointGrants)
      ? raw.powerPointGrants.map((value) => {
          const grant = asRecord(value);
          return {
            id: String(grant.id ?? ""),
            campaignId: String(grant.campaignId ?? ""),
            amount: Number(grant.amount),
            source: String(grant.source ?? ""),
            reason: String(grant.reason ?? ""),
            createdBy: String(grant.createdBy ?? ""),
            createdAt: date(grant.createdAt),
            recipients: Array.isArray(grant.recipients)
              ? grant.recipients.map((recipient) => {
                  const item = asRecord(recipient);
                  return {
                    userId: String(item.userId ?? ""),
                    characterId: String(item.characterId ?? ""),
                    balanceBefore: Number(item.balanceBefore),
                    balanceAfter: Number(item.balanceAfter),
                  };
                })
              : [],
          } satisfies CampaignPowerPointGrant;
        })
      : [],
  };
}

export class FirebaseCampaignRepository implements CampaignRepository {
  constructor(public readonly userId: string) {}

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const user = getClientAuth().currentUser;
    if (!user || user.uid !== this.userId) {
      throw new Error("Entre novamente para acessar as campanhas.");
    }
    const token = await user.getIdToken();
    const response = await fetch(path, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...init?.headers,
      },
    });
    const payload = (await response.json().catch(() => ({}))) as unknown;
    if (!response.ok) {
      const message =
        typeof payload === "object" &&
        payload !== null &&
        "message" in payload &&
        typeof payload.message === "string"
          ? payload.message
          : "Não foi possível concluir a operação da campanha.";
      throw new Error(message);
    }
    return payload as T;
  }

  async listCampaigns(): Promise<Campaign[]> {
    const result = await this.request<{ campaigns: unknown[] }>(
      "/api/campaigns",
    );
    return result.campaigns.map(campaignFrom);
  }

  async getCampaign(campaignId: string): Promise<CampaignDetail> {
    return detailFrom(
      await this.request(`/api/campaigns/${encodeURIComponent(campaignId)}`),
    );
  }

  async previewInvitation(
    campaignId: string,
    token: string,
  ): Promise<{ campaignId: string; campaignName: string; expiresAt: Date }> {
    const result = await this.request<{
      invitationPreview: {
        campaignId: string;
        campaignName: string;
        expiresAt: unknown;
      };
    }>(
      `/api/campaigns/${encodeURIComponent(campaignId)}?inviteToken=${encodeURIComponent(token)}`,
    );
    return {
      campaignId: result.invitationPreview.campaignId,
      campaignName: result.invitationPreview.campaignName,
      expiresAt: date(result.invitationPreview.expiresAt),
    };
  }

  async createCampaign(name: string): Promise<CampaignDetail> {
    return detailFrom(
      await this.request("/api/campaigns", {
        method: "POST",
        body: JSON.stringify({ name }),
      }),
    );
  }

  async runCampaignCommand(
    campaignId: string,
    command: CampaignCommand,
  ): Promise<{ detail?: CampaignDetail; invitationUrl?: string }> {
    const result = await this.request<{
      campaign: unknown;
      vehicles?: unknown[];
      invitationToken?: string;
    }>(`/api/campaigns/${encodeURIComponent(campaignId)}`, {
      method: "PATCH",
      body: JSON.stringify(command),
    });
    if (command.type === "decline-invitation") return {};
    const detail = result.campaign
      ? detailFrom({ campaign: result.campaign, vehicles: result.vehicles })
      : undefined;
    return {
      ...(detail ? { detail } : {}),
      ...(result.invitationToken
        ? {
            invitationUrl: `${window.location.origin}${campaignInvitationPath(campaignId, result.invitationToken)}`,
          }
        : {}),
    };
  }

  async runVehicleCommand(
    campaignId: string,
    command: CampaignVehicleCommand,
  ): Promise<CampaignDetail> {
    return detailFrom(
      await this.request(
        `/api/campaigns/${encodeURIComponent(campaignId)}/vehicles`,
        {
          method: "POST",
          body: JSON.stringify(command),
        },
      ),
    );
  }

  async runPowerPointGrant(
    campaignId: string,
    command: CampaignPowerPointGrantCommand,
  ): Promise<CampaignDetail> {
    await this.request(
      `/api/campaigns/${encodeURIComponent(campaignId)}/power-point-grants`,
      { method: "POST", body: JSON.stringify(command) },
    );
    return this.getCampaign(campaignId);
  }
}
