import { HQ_ACTIVE_LIMIT } from "@/modules/campaigns/domain/headquarters";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import {
  acceptCampaignInvitation,
  createCampaignInvitation,
  declineCampaignInvitation,
  leaveCampaign,
  registerCampaignCharacter,
  removeCampaignMember,
  revokeCampaignInvitation,
} from "@/modules/campaigns";
import { visiblePowerPointGrants } from "@/services/repository/campaign-repo";
import {
  campaignDocument,
  campaignFromDocument,
  invitationTokenHash,
  loadCampaignDetail,
  publicCampaign,
  requestObject,
  requiredString,
  requiredVersion,
  requireCampaignAdministrator,
  requireCampaignMember,
  verifyCampaignRequest,
} from "../campaign-api";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ campaignId: string }>;
}

function statusFor(cause: unknown): number {
  const message = cause instanceof Error ? cause.message : "";
  if (message.includes("Somente") || message.includes("Apenas membros")) {
    return 403;
  }
  if (message.includes("mudou") || message.includes("Atualize")) return 409;
  return 400;
}

export async function GET(request: Request, context: RouteContext) {
  const actor = await verifyCampaignRequest(request);
  if (!actor) {
    return NextResponse.json(
      { message: "Autenticação necessária." },
      { status: 401 },
    );
  }
  const { campaignId } = await context.params;
  try {
    const db = getAdminDb();
    const reference = db.collection("campaigns").doc(campaignId);
    const snapshot = await reference.get();
    if (!snapshot.exists) {
      return NextResponse.json(
        { message: "Campanha não encontrada." },
        { status: 404 },
      );
    }
    const campaign = campaignFromDocument(snapshot.id, snapshot.data()!);
    const url = new URL(request.url);
    const inviteToken = url.searchParams.get("inviteToken");
    if (!campaign.members.some((member) => member.userId === actor.uid)) {
      if (inviteToken) {
        const hash = invitationTokenHash(inviteToken);
        const invitation = campaign.invitations.find(
          (entry) => entry.tokenHash === hash,
        );
        if (
          invitation &&
          !invitation.revokedAt &&
          !invitation.acceptedAt &&
          !invitation.declinedAt &&
          invitation.expiresAt > new Date()
        ) {
          return NextResponse.json({
            invitationPreview: {
              campaignId: campaign.id,
              campaignName: campaign.name,
              expiresAt: invitation.expiresAt,
            },
          });
        }
        return NextResponse.json(
          {
            message: "Este convite expirou, foi revogado ou já foi respondido.",
          },
          { status: 410 },
        );
      }
      return NextResponse.json(
        { message: "Acesso restrito aos membros da campanha." },
        { status: 403 },
      );
    }
    const detail = await loadCampaignDetail(db, campaign);
    return NextResponse.json({
      campaign: publicCampaign(detail.campaign),
      vehicles: detail.vehicles,
      powerPointGrants: visiblePowerPointGrants(
        detail.campaign,
        actor.uid,
        detail.powerPointGrants ?? [],
      ),
    });
  } catch (cause) {
    console.error("[CampaignAPI] read failed", cause);
    return NextResponse.json(
      { message: "Não foi possível consultar a campanha." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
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
    const reference = db.collection("campaigns").doc(campaignId);
    const invitationToken =
      type === "create-invitation"
        ? randomBytes(32).toString("base64url")
        : undefined;
    const invitationId =
      type === "create-invitation" ? randomUUID() : undefined;
    const now = new Date();

    const updated = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, actor.uid, transaction);
      const snapshot = await transaction.get(reference);
      if (!snapshot.exists) throw new Error("Campanha não encontrada.");
      const current = campaignFromDocument(snapshot.id, snapshot.data()!);
      await assertAccountsNotUnderErasure(db, current.members.map(({ userId }) => userId), transaction);
      if (type !== "accept-invitation" && type !== "decline-invitation") {
        requireCampaignMember(current, actor.uid);
        if (requiredVersion(body.expectedVersion) !== current.version) {
          throw new Error(
            "A campanha mudou; atualize antes de repetir a operação.",
          );
        }
      }
      let campaign = current;
      let invitationResult: string | undefined;

      switch (type) {
        case "create-invitation": {
          requireCampaignAdministrator(current, actor.uid);
          const token = invitationToken!;
          const invitation = createCampaignInvitation(
            current,
            {
              id: invitationId!,
              createdBy: actor.uid,
              tokenHash: invitationTokenHash(token),
              expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
            },
            actor.uid,
            now,
          );
          campaign = invitation;
          invitationResult = token;
          break;
        }
        case "revoke-invitation":
          campaign = revokeCampaignInvitation(
            current,
            requiredString(body.invitationId, "O convite"),
            actor.uid,
            now,
          );
          break;
        case "link-character": {
          const characterId = requiredString(body.characterId, "O personagem");
          const characterReference = db
            .collection("users")
            .doc(actor.uid)
            .collection("characters")
            .doc(characterId);
          const characterSnapshot = await transaction.get(characterReference);
          if (!characterSnapshot.exists) {
            throw new Error(
              "O personagem não pertence ao usuário autenticado.",
            );
          }
          const data = characterSnapshot.data()!;
          if (data.userId !== actor.uid) {
            throw new Error(
              "O personagem não pertence ao usuário autenticado.",
            );
          }
          campaign = registerCampaignCharacter(
            current,
            actor.uid,
            characterId,
            [characterId],
            now,
          );
          break;
        }
        case "remove-member":
        case "leave": {
          const userId =
            type === "leave"
              ? actor.uid
              : requiredString(body.userId, "O membro");
          if (type === "remove-member") {
            requireCampaignAdministrator(current, actor.uid);
          }
          const registrationQuery = db
            .collection("vehicleRegistry")
            .where("campaignId", "==", campaignId);
          const registrations = await transaction.get(registrationQuery);
          if (
            registrations.docs.some((document) => {
              const vehicle = document.data();
              const owner = vehicle.owner as
                | Record<string, unknown>
                | undefined;
              const custody = vehicle.custody as
                | Record<string, unknown>
                | undefined;
              const offer = vehicle.transferOffer as
                | Record<string, unknown>
                | undefined;
              const contributions = Array.isArray(vehicle.costShares)
                ? (vehicle.costShares as Array<Record<string, unknown>>)
                : [];
              return (
                owner?.userId === userId ||
                custody?.userId === userId ||
                offer?.recipientUserId === userId ||
                contributions.some((share) => share.userId === userId)
              );
            })
          ) {
            throw new Error(
              "Resolva veículos em custódia, propriedade ou contribuição antes de remover o membro.",
            );
          }
          const activeHeadquarters = await transaction.get(db.collection("campaignHeadquarters")
            .doc(campaignId).collection("bases").where("active", "==", true).limit(HQ_ACTIVE_LIMIT));
          if (activeHeadquarters.docs.some((document) => {
            const base = document.data();
            return typeof base.constructionPrice === "number" && (base.ownerId === userId ||
              (Array.isArray(base.contributions) && base.contributions.some((share) => share?.userId === userId)));
          })) {
            throw new Error("Atualize o rateio ou desvincule a sede da campanha antes de remover o membro.");
          }
          campaign =
            type === "leave"
              ? leaveCampaign(current, actor.uid, now)
              : removeCampaignMember(current, userId, actor.uid, now);
          break;
        }
        case "accept-invitation": {
          const token = requiredString(body.token, "O token do convite");
          campaign = acceptCampaignInvitation(
            current,
            invitationTokenHash(token),
            actor.uid,
            now,
          );
          break;
        }
        case "decline-invitation": {
          const token = requiredString(body.token, "O token do convite");
          campaign = declineCampaignInvitation(
            current,
            invitationTokenHash(token),
            actor.uid,
            now,
          );
          break;
        }
        default:
          throw new Error("Operação de campanha desconhecida.");
      }

      transaction.set(reference, campaignDocument(campaign));
      return { campaign, invitationToken: invitationResult };
    });

    if (type === "decline-invitation") {
      return NextResponse.json({ accepted: false });
    }
    const detail = await loadCampaignDetail(db, updated.campaign);
    return NextResponse.json({
      campaign: publicCampaign(detail.campaign),
      vehicles: detail.vehicles,
      ...(updated.invitationToken
        ? { invitationToken: updated.invitationToken }
        : {}),
    });
  } catch (cause) {
    const status = statusFor(cause);
    if (status >= 500) console.error("[CampaignAPI] mutation failed", cause);
    return NextResponse.json(
      {
        message:
          cause instanceof Error ? cause.message : "Solicitação inválida.",
      },
      { status },
    );
  }
}
