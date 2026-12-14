import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { calculateEquipmentPointBreakdown, type CharacterAsset } from "@/modules/character-assets";
import { quoteHeadquartersConstruction } from "@/modules/character-assets/domain/headquarters-construction";
import { AccountErasureWriteLocked, assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { projectCampaignVehicleFunding } from "@/services/repository/campaign-repo";
import {
  findProtectedHeadquartersAsset, headquartersFundingKey,
  normalizeHeadquartersContributions, readHeadquartersFunding, reviseHeadquartersFunding,
  type HeadquartersFundingKey,
} from "@/modules/campaigns/domain/headquarters-funding";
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

class MissingHeadquartersSheet extends HeadquartersError {
  constructor() {
    super("Ficha não encontrada.", 404);
  }
}

function key(...parts: string[]): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

function redact(
  bases: CampaignHeadquarters[],
  administrator: boolean,
): CampaignHeadquarters[] {
  return administrator ? bases : bases.map(({ contributions: _privateFunding, ...base }) =>
    ({ ...base, access: [] }));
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

        async function readSheet(userId: string, characterId: string) {
          const ref = db.collection("users").doc(userId).collection("characters").doc(characterId);
          const sheetData = (await tx.get(ref)).data();
          if (!sheetData) throw new MissingHeadquartersSheet();
          if (sheetData.userId !== userId)
            throw new HeadquartersError("A ficha não pertence à conta informada.", 409);
          if (command && ["share", "rebuild", "unlink", "link", "transmit"].includes(command.type))
            await assertAccountNotUnderErasure(db, userId, tx);
          const character = mapFirestoreToCharacter(characterId, sheetData);
          const funding = readHeadquartersFunding(sheetData.campaignVehicleFunding);
          if (!funding) throw new HeadquartersError("O rateio salvo precisa de revisão antes de operar esta sede.", 409);
          return { ref, sheetData, character, funding, key: { userId, characterId } };
        }

        function remaining(
          sheet: Awaited<ReturnType<typeof readSheet>>,
          funding = sheet.funding,
        ) {
          const character = projectCampaignVehicleFunding(sheet.character, funding);
          return calculateEquipmentPointBreakdown(character.advantages, character.assets).remaining;
        }

        async function loadProfile(userId: string, characterId: string,
          assetId: string, feature: string | null, allowedBaseId?: string) {
          const sheet = await readSheet(userId, characterId);
          const assets = sheet.character.assets?.filter((entry) => entry?.id === assetId) ?? [];
          const asset = assets.length === 1 ? assets[0] : undefined;
          const profile = asset ? describeHeadquarters(asset, feature) : null;
          const balance = remaining(sheet);
          if (!profile || !asset || !Number.isSafeInteger(balance) || balance < 0 ||
              findProtectedHeadquartersAsset(sheet.funding, assetId,
                allowedBaseId ? { campaignId, baseId: allowedBaseId } : undefined))
            throw new HeadquartersError("Sede indisponível, sem saldo ou sem a instalação confirmada.", 409);
          return { sheet, profile, asset };
        }

        function fundingChanges(
          current: CampaignHeadquarters | undefined,
          target: CampaignHeadquarters,
          sheets: readonly Awaited<ReturnType<typeof readSheet>>[],
          rebuiltAsset?: CharacterAsset,
        ) {
          return sheets.map((sheet) => {
            const next = reviseHeadquartersFunding(campaignId, target, sheet.key, sheet.funding);
            const assets = rebuiltAsset && sheet.key.userId === target.ownerId &&
              sheet.key.characterId === target.characterId && Array.isArray(sheet.sheetData.assets)
                ? (sheet.sheetData.assets as CharacterAsset[]).map((asset) =>
                    asset.id === rebuiltAsset.id
                      ? { ...asset, profile: rebuiltAsset.profile, pointCost: rebuiltAsset.pointCost } : asset)
                : undefined;
            const nextRemaining = remaining(assets ? {
              ...sheet, character: { ...sheet.character, assets },
            } : sheet, next);
            if (!Number.isSafeInteger(nextRemaining) || (nextRemaining < 0 && nextRemaining < remaining(sheet)))
              throw new HeadquartersError("Uma ficha não tem saldo para a nova contribuição.", 409);
            if (current?.contributions?.length && sheet.key.userId === current.ownerId &&
                sheet.key.characterId === current.characterId &&
                !sheet.funding.some((entry) => entry.role === "owner" && entry.campaignId === campaignId &&
                  entry.headquarters?.baseId === current.id && !entry.headquarters.markerOnly &&
                  entry.vehicleAssetId === current.assetId && entry.canonicalEquipmentCost === current.constructionPrice))
              throw new HeadquartersError("Rateio da sede ausente; mantenha o vínculo e revise a ficha.", 409);
            return { sheet, next, assets };
          });
        }

        function writeFundingChanges(changes: ReturnType<typeof fundingChanges>) {
          for (const { sheet, next, assets } of changes) {
            if (!assets && JSON.stringify(next) === JSON.stringify(sheet.funding)) continue;
            tx.update(sheet.ref, {
              campaignVehicleFunding: next,
              headquartersAssetWriteLocked: next.some((entry) => entry.headquarters && entry.role === "owner"),
              headquartersFundingDeleteLocked: next.some((entry) => entry.headquarters !== undefined),
              ...(assets ? { assets } : {}),
              version: Number(sheet.sheetData.version ?? 0) + 1,
              updatedAt: new Date(),
            });
          }
        }

        async function affectedSheets(
          base: CampaignHeadquarters,
          next: readonly HeadquartersFundingKey[],
          releaseMissingOwner = false,
        ) {
          const ownerKey = { userId: base.ownerId, characterId: base.characterId };
          const keys = [ownerKey, ...(base.contributions ?? []), ...next];
          const unique = new Map(keys.map((key) => [headquartersFundingKey(key), key]));
          const required = new Set(next.map(headquartersFundingKey));
          if (!releaseMissingOwner) required.add(headquartersFundingKey(ownerKey));
          const states = await Promise.all([...unique].map(async ([key, { userId, characterId }]) => {
            try {
              return await readSheet(userId, characterId);
            } catch (error) {
              // A prior contribution from an already-deleted sheet must not
              // strand the living owner; missing new contributors still fail.
              if (error instanceof MissingHeadquartersSheet && !required.has(key)) return;
              throw error;
            }
          }));
          return states.filter((sheet): sheet is NonNullable<typeof sheet> => sheet !== undefined);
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
          const [previous, { profile, sheet }] = await Promise.all([
            tx.get(ref),
            loadProfile(
              actor.uid,
              command.characterId,
              command.assetId,
              command.communicationsFeature,
              id,
            ),
          ]);
          const old = previous.data() as CampaignHeadquarters | undefined;
          const sameMembership =
            old?.active && old.ownerJoinedAt === member.joinedAt.toISOString();
          if (old?.contributions?.length && (!sameMembership || old.constructionPrice !== profile.constructionPrice))
            throw new HeadquartersError("Atualize o rateio antes de mudar o vínculo da sede.", 409);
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
            ...(profile.constructionPrice === undefined ? {} : {
              fundingRevision: (old?.fundingRevision ?? 0) +
                (old?.active && (!sameMembership || old.communicationsFeature !== profile.communicationsFeature) ? 1 : 0),
              contributions: old?.contributions ?? [],
            }),
            generation: sameMembership
              ? old.generation
              : (old?.generation ?? 0) + 1,
          };
          const changes = profile.constructionPrice === undefined ? [] : fundingChanges(old, base, [sheet]);
          if (nextDirectoryVersion !== null)
            tx.set(directoryRef, { version: nextDirectoryVersion });
          writeFundingChanges(changes);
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
        if (command?.type === "share" || command?.type === "rebuild") {
          if (actor.uid !== base.ownerId || !liveHeadquartersOwner(campaign, base) ||
              base.constructionPrice === undefined)
            throw new HeadquartersError("O GM proprietário precisa manter uma sede estruturada vinculada.", 403);
          if (command.expectedRevision !== (base.fundingRevision ?? 0))
            throw new HeadquartersError("A sede mudou. Atualize a revisão antes de salvar.", 409);
          const current = await loadProfile(base.ownerId, base.characterId, base.assetId,
            base.communicationsFeature, base.id);
          if (current.profile.constructionPrice !== base.constructionPrice || current.asset.alternateEquipment)
            throw new HeadquartersError("Desvincule as alternativas pessoais antes de financiar ou reconstruir esta sede.", 409);
          const fundingRevision = command.expectedRevision + 1;
          if (command.type === "share") {
            const contributions = normalizeHeadquartersContributions(campaign, base.constructionPrice, command.contributions);
            if (!contributions)
              throw new HeadquartersError("Divida o custo integral entre fichas ligadas de membros distintos.", 409);
            const next = { ...base, contributions, fundingRevision };
            const sheets = await affectedSheets(base, contributions);
            const changes = fundingChanges(base, next, sheets);
            writeFundingChanges(changes);
            tx.set(baseRef, next);
            return { bases: [next] };
          }

          const quote = quoteHeadquartersConstruction(command.profile);
          if (quote.status !== "priced" || (base.contributions?.length
              ? quote.points !== base.constructionPrice : quote.points > base.constructionPrice))
            throw new HeadquartersError("A nova estrutura deve caber no orçamento da sede atual.", 409);
          const rebuilt = { ...current.asset, profile: command.profile, pointCost: quote.points };
          const replacementProfile = describeHeadquarters(rebuilt, command.communicationsFeature);
          if (!replacementProfile) throw new HeadquartersError("A reconstrução não tem instalação ou orçamento válidos.", 409);
          const next = { ...base, ...replacementProfile, generation: base.generation + 1, fundingRevision };
          const sheets = await affectedSheets(base, base.contributions ?? []);
          const changes = fundingChanges(base, next, sheets, rebuilt);
          const history = baseRef.collection("rebuilds").doc(String(base.generation));
          writeFundingChanges(changes);
          tx.create(history, { priorProfile: current.asset.profile, pointCost: base.constructionPrice, replacedAt: new Date() });
          tx.set(baseRef, next);
          return { bases: [next] };
        }
        if (command?.type === "unlink") {
          const ownerStillLinked = liveHeadquartersOwner(campaign, base);
          if (base.contributions?.length && actor.uid !== base.ownerId && ownerStillLinked)
            throw new HeadquartersError("Somente o proprietário pode encerrar uma sede com contribuições.", 403);
          const nextDirectoryVersion = await bumpDirectory();
          const inactive = { ...base, active: false, access: [], contributions: [],
            ...(base.fundingRevision === undefined ? {} : { fundingRevision: base.fundingRevision + 1 }) };
          const changes = base.constructionPrice === undefined ? [] :
            fundingChanges(base, inactive, await affectedSheets(base, [], !ownerStillLinked));
          tx.set(directoryRef, { version: nextDirectoryVersion });
          writeFundingChanges(changes);
          tx.set(baseRef, inactive);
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
          if (base.constructionPrice !== undefined && command.generation !== base.generation)
            throw new HeadquartersError("O canal da sede mudou. Atualize antes de enviar.", 409);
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
            base.id,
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
    if (cause instanceof AccountErasureWriteLocked)
      return NextResponse.json({ message: "Uma conta vinculada está em processo de exclusão." }, { status: 409 });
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
