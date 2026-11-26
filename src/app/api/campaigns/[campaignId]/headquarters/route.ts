import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { calculateEquipmentPointBreakdown } from "@/modules/character-assets";
import {
  canAccessHeadquarters,
  describeHeadquarters,
  headquartersDocumentId,
  HQ_ACTIVE_LIMIT,
  HQ_HISTORY_LIMIT,
  liveHeadquartersOwner,
  parseHeadquartersCommand,
  type CampaignHeadquarters,
  type HeadquartersResponse,
  type HeadquartersTransmission,
} from "@/modules/campaigns/domain/headquarters";
import {
  campaignFromDocument,
  requestObject,
  verifyCampaignRequest,
} from "../../campaign-api";

export const runtime = "nodejs";
type Context = { params: Promise<{ campaignId: string }> };

class HeadquartersError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function key(...parts: string[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

function redact(
  bases: CampaignHeadquarters[],
  administrator: boolean,
): CampaignHeadquarters[] {
  return administrator ? bases : bases.map((base) => ({ ...base, access: [] }));
}

async function handle(request: Request, { params }: Context, write: boolean) {
  const actor = await verifyCampaignRequest(request);
  if (!actor)
    return NextResponse.json(
      { message: "Autenticação necessária." },
      { status: 401 },
    );

  try {
    const { campaignId } = await params;
    if (!headquartersDocumentId(campaignId))
      throw new HeadquartersError("Campanha inválida.", 400);
    const requestedBase = new URL(request.url).searchParams.get("baseId");
    if (requestedBase !== null && !/^[a-f0-9]{64}$/.test(requestedBase)) {
      throw new HeadquartersError("Base inválida.", 400);
    }

    const command = write
      ? parseHeadquartersCommand(await requestObject(request).catch(() => ({})))
      : undefined;
    if (write && !command)
      throw new HeadquartersError("Ação de Headquarters inválida.", 400);

    const db = getAdminDb();
    const campaignRef = db.collection("campaigns").doc(campaignId);
    const directoryRef = db.collection("campaignHeadquarters").doc(campaignId);
    const bases = directoryRef.collection("bases");
    const result = await db.runTransaction(
      async (tx): Promise<HeadquartersResponse> => {
        const campaignSnapshot = await tx.get(campaignRef);
        if (!campaignSnapshot.exists)
          throw new HeadquartersError("Campanha não encontrada.", 404);
        const campaign = campaignFromDocument(
          campaignId,
          campaignSnapshot.data()!,
        );
        const member = campaign.members.find(
          (entry) => entry.userId === actor.uid,
        );
        if (!member)
          throw new HeadquartersError(
            "Apenas membros da campanha têm acesso.",
            403,
          );
        const administrator = member.role === "administrator";
        if (command && command.type !== "transmit" && !administrator) {
          throw new HeadquartersError(
            "Somente o GM pode vincular bases e gerenciar acessos.",
            403,
          );
        }

        async function loadProfile(
          userId: string,
          characterId: string,
          assetId: string,
          feature: string | null,
        ) {
          const sheetRef = db
            .collection("users")
            .doc(userId)
            .collection("characters")
            .doc(characterId);
          const sheet = await tx.get(sheetRef);
          const sheetData = sheet.data();
          if (!sheetData || sheetData.userId !== userId) {
            throw new HeadquartersError(
              "Ficha proprietária não encontrada.",
              404,
            );
          }
          const character = mapFirestoreToCharacter(characterId, sheetData);
          const asset = character.assets?.find(
            (entry) => entry?.id === assetId,
          );
          const profile = asset ? describeHeadquarters(asset, feature) : null;
          const budget = calculateEquipmentPointBreakdown(
            character.advantages,
            character.assets,
          );
          if (
            !profile ||
            !Number.isSafeInteger(budget.remaining) ||
            budget.remaining < 0
          ) {
            throw new HeadquartersError(
              "A base não é válida, não tem custo suficiente ou não possui a Feature confirmada.",
              409,
            );
          }
          return profile;
        }

        async function bumpDirectory() {
          // Serializes changes to the number of linked bases, even when two links
          // target different documents and the previous search is empty.
          const directory = (await tx.get(directoryRef)).data();
          const version: unknown = directory?.version;
          return typeof version === "number" && Number.isSafeInteger(version)
            ? version + 1
            : 1;
        }

        if (command?.type === "link") {
          if (!member.characterIds.includes(command.characterId)) {
            throw new HeadquartersError(
              "O GM só pode vincular bases de suas próprias fichas ligadas à campanha.",
              403,
            );
          }
          const id = key(actor.uid, command.characterId, command.assetId);
          const ref = bases.doc(id);
          const [previous, profile] = await Promise.all([
            tx.get(ref),
            loadProfile(
              actor.uid,
              command.characterId,
              command.assetId,
              command.communicationsFeature,
            ),
          ]);
          const old = previous.data() as CampaignHeadquarters | undefined;
          const sameMembership =
            old?.active && old.ownerJoinedAt === member.joinedAt.toISOString();
          const nextDirectoryVersion = old?.active
            ? null
            : await bumpDirectory();
          if (!old?.active) {
            const active = await tx.get(
              bases.where("active", "==", true).limit(HQ_ACTIVE_LIMIT),
            );
            if (active.size >= HQ_ACTIVE_LIMIT)
              throw new HeadquartersError(
                "Limite de bases vinculadas atingido.",
                409,
              );
          }
          const base: CampaignHeadquarters = {
            ...profile,
            id,
            ownerId: actor.uid,
            ownerJoinedAt: member.joinedAt.toISOString(),
            characterId: command.characterId,
            assetId: command.assetId,
            active: true,
            access: sameMembership ? old.access : [],
            generation: sameMembership
              ? old.generation
              : (old?.generation ?? 0) + 1,
          };
          if (nextDirectoryVersion !== null)
            tx.set(directoryRef, { version: nextDirectoryVersion });
          tx.set(ref, base);
          return { bases: [base] };
        }

        const id = command?.baseId ?? requestedBase;
        if (id === null) {
          const snapshots = await tx.get(
            bases.where("active", "==", true).limit(HQ_ACTIVE_LIMIT),
          );
          const visible = snapshots.docs
            .map((snapshot) => snapshot.data() as CampaignHeadquarters)
            .filter(
              (base) =>
                canAccessHeadquarters(member, base) &&
                (administrator || liveHeadquartersOwner(campaign, base)),
            );
          return { bases: redact(visible, administrator) };
        }

        const baseRef = bases.doc(id);
        const snapshot = await tx.get(baseRef);
        const base = snapshot.data() as CampaignHeadquarters | undefined;
        if (!base || !canAccessHeadquarters(member, base)) {
          throw new HeadquartersError(
            "Base não encontrada ou sem acesso.",
            404,
          );
        }
        if (command?.type === "unlink") {
          const nextDirectoryVersion = await bumpDirectory();
          tx.set(directoryRef, { version: nextDirectoryVersion });
          tx.update(baseRef, { active: false, access: [] });
          return { bases: [] };
        }
        if (command?.type === "revoke" || command?.type === "grant") {
          const target = campaign.members.find(
            (entry) => entry.userId === command.userId,
          );
          if (
            command.type === "grant" &&
            (!target ||
              target.role === "administrator" ||
              !liveHeadquartersOwner(campaign, base))
          ) {
            throw new HeadquartersError(
              "O acesso só pode ser concedido a jogadores atuais de uma base vinculada.",
              409,
            );
          }
          const access = base.access.filter(
            (grant) => grant.userId !== command.userId,
          );
          if (command.type === "grant" && target) {
            access.push({
              userId: target.userId,
              memberSince: target.joinedAt.toISOString(),
            });
          }
          tx.update(baseRef, { access });
          return { bases: [{ ...base, access }] };
        }

        if (!liveHeadquartersOwner(campaign, base)) {
          throw new HeadquartersError(
            "A ficha proprietária não está mais vinculada.",
            409,
          );
        }
        const transmissions = baseRef
          .collection("sessions")
          .doc(String(base.generation))
          .collection("transmissions");
        if (command?.type === "transmit") {
          if (base.communicationsFeature === null) {
            throw new HeadquartersError(
              "A base não tem Comunicações confirmadas pelo GM.",
              409,
            );
          }
          // The sheet remains the source of truth. Removing the feature or its equipment funding disables transmissions.
          await loadProfile(
            base.ownerId,
            base.characterId,
            base.assetId,
            base.communicationsFeature,
          );
          const eventId = key(actor.uid, command.commandId);
          const ref = transmissions.doc(eventId);
          const existing = (await tx.get(ref)).data() as
            | HeadquartersTransmission
            | undefined;
          if (existing && existing.text !== command.text) {
            throw new HeadquartersError(
              "A transmissão já foi registrada com outro texto.",
              409,
            );
          }
          const entry: HeadquartersTransmission = existing ?? {
            id: eventId,
            type: "communications",
            senderId: actor.uid,
            text: command.text,
            createdAt: new Date().toISOString(),
          };
          if (!existing) tx.create(ref, entry);
          return {
            bases: redact([base], administrator),
            transmissions: [entry],
          };
        }

        const entries = await tx.get(
          transmissions.orderBy("createdAt", "desc").limit(HQ_HISTORY_LIMIT),
        );
        return {
          bases: redact([base], administrator),
          transmissions: entries.docs.map(
            (entry) => entry.data() as HeadquartersTransmission,
          ),
        };
      },
    );

    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (cause) {
    if (cause instanceof HeadquartersError)
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    console.error("[Headquarters] action failed", cause);
    return NextResponse.json(
      { message: "Não foi possível acessar Headquarters." },
      { status: 500 },
    );
  }
}

export function GET(request: Request, context: Context) {
  return handle(request, context, false);
}

export function POST(request: Request, context: Context) {
  return handle(request, context, true);
}
