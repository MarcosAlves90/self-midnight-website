import { isDeepStrictEqual } from "node:util";
import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import { assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { canUseCampaignNpcSheet } from "@/modules/campaigns/domain/campaign-npcs";
import type { Campaign } from "@/modules/campaigns";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import {
  attachNpcToPrep,
  canBindPrepToEncounter,
  createNpcTemplate,
  parsePrepCommand,
  prepareEncounter,
  saveObstacleToPrep,
  type EncounterPrep,
  type NpcTemplate,
} from "@/modules/gm-prep/prep";
import { campaignFromDocument } from "../../../campaigns/campaign-api";
import { mapStoredEncounter } from "../../encounter-document";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
type Db = ReturnType<typeof getAdminDb>;
type Read = (
  ref: FirebaseFirestore.DocumentReference,
) => Promise<FirebaseFirestore.DocumentSnapshot>;
class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
function failure(cause: unknown) {
  return NextResponse.json(
    {
      message:
        cause instanceof Error
          ? cause.message
          : "Não foi possível consultar a preparação.",
    },
    { status: cause instanceof HttpError ? cause.status : 409 },
  );
}
async function requireUser(request: Request) {
  const token = request.headers
    .get("Authorization")
    ?.match(/^Bearer (\S+)$/)?.[1];
  if (token) {
    try {
      return (await verifyIdToken(token)).uid;
    } catch {
      /* invalid token */
    }
  }
  throw new HttpError(401, "Autenticação necessária.");
}
function from<T>(snapshot: FirebaseFirestore.DocumentSnapshot) {
  return snapshot.exists ? (snapshot.data() as T) : undefined;
}
async function requireGmEncounter(db: Db, read: Read, id: string, uid: string, tx?: FirebaseFirestore.Transaction) {
  const snapshot = await read(db.collection("encounters").doc(id));
  if (!snapshot.exists) throw new HttpError(404, "Encontro não encontrado.");
  await assertTableAccess(db, tx, snapshot.data(), { uid }, () => new HttpError(404, "Encontro não encontrado."), true);
  const encounter = mapStoredEncounter(id, snapshot.data()!);
  if (encounter.adminId !== uid)
    throw new HttpError(403, "A preparação é restrita ao GM deste encontro.");
  return encounter;
}
function requireGmCampaign(campaign: Campaign, uid: string) {
  const gm = campaign.members.find(
    (member) => member.userId === uid && member.role === "administrator",
  );
  if (!gm)
    throw new HttpError(403, "A preparação é restrita ao GM desta campanha.");
  return gm;
}
async function readCampaign(db: Db, read: Read, id: string) {
  const snapshot = await read(db.collection("campaigns").doc(id));
  if (!snapshot.exists) throw new HttpError(404, "Campanha não encontrada.");
  return campaignFromDocument(snapshot.id, snapshot.data()!);
}
async function readSheet(db: Db, read: Read, ownerId: string, sheetId: string) {
  const snapshot = await read(
    db.collection("users").doc(ownerId).collection("characters").doc(sheetId),
  );
  if (!snapshot.exists) throw new HttpError(404, "Ficha não encontrada.");
  const sheet = mapFirestoreToCharacter(snapshot.id, snapshot.data()!);
  if (sheet.userId !== ownerId || sheet.id !== sheetId)
    throw new HttpError(403, "Ficha inválida para este GM.");
  return sheet;
}
function templateRef(
  db: Db,
  campaignId: string,
  ownerId: string,
  sheetId: string,
) {
  const id = createHash("sha256")
    .update(JSON.stringify([ownerId, sheetId]))
    .digest("hex");
  return db
    .collection("gmCampaignPrep")
    .doc(campaignId)
    .collection("npcTemplates")
    .doc(id);
}

export async function GET(request: Request, { params }: Context) {
  try {
    const uid = await requireUser(request);
    const { encounterId } = await params;
    const db = getAdminDb();
    const read: Read = (ref) => ref.get();
    const encounter = await requireGmEncounter(db, read, encounterId, uid);
    const prep = from<EncounterPrep>(
      await read(db.collection("gmEncounterPrep").doc(encounterId)),
    );
    const campaigns = (
      await db
        .collection("campaigns")
        .where("memberUserIds", "array-contains", uid)
        .get()
    ).docs
      .map((snapshot) => campaignFromDocument(snapshot.id, snapshot.data()))
      .filter((campaign) =>
        campaign.members.some(
          (member) => member.userId === uid && member.role === "administrator",
        ),
      );
    const campaignId =
      new URL(request.url).searchParams.get("campaignId") ||
      prep?.campaignId ||
      null;
    const campaign = campaigns.find((entry) => entry.id === campaignId);
    if (campaignId && !campaign)
      throw new HttpError(403, "A preparação é restrita ao GM da campanha.");
    if (prep && !campaigns.some((entry) => entry.id === prep.campaignId))
      throw new HttpError(403, "Sem acesso à campanha vinculada.");
    const available = campaigns.map(({ id, name }) => ({ id, name }));
    if (!campaign)
      return NextResponse.json({
        campaigns: available,
        prep: prep ?? null,
        sheets: [],
        templates: [],
        participants: [],
        canLink: false,
      });
    const gm = requireGmCampaign(campaign, uid);
    const sheetIds = gm.characterIds.slice(0, 64);
    const [optionSheets, templates] = await Promise.all([
      Promise.all(
        sheetIds.map(async (id) => {
          try {
            const sheet = await readSheet(db, read, uid, id);
            return {
              id,
              label: sheet.identity.heroName || sheet.identity.name || id,
            };
          } catch (cause) {
            if (cause instanceof HttpError && cause.status === 404) return null;
            throw cause;
          }
        }),
      ),
      Promise.all(
        sheetIds.map(async (id) =>
          from<NpcTemplate>(await read(templateRef(db, campaign.id, uid, id))),
        ),
      ),
    ]);
    const participants = Object.values(encounter.state.participants).flatMap(
      (entry) =>
        entry.kind !== "object" &&
        entry.npcCampaignId === campaign.id &&
        entry.characterId &&
        getEncounterParticipantUserId(entry) === uid &&
        gm.characterIds.includes(entry.characterId)
          ? [{ id: entry.id, label: entry.label, sheetId: entry.characterId }]
          : [],
    );
    return NextResponse.json({
      campaigns: available,
      prep: prep ?? null,
      sheets: optionSheets.filter(Boolean),
      templates: templates.filter(Boolean),
      participants,
      canLink:
        encounter.status === "active" &&
        (!prep || prep.campaignId === campaign.id) &&
        canBindPrepToEncounter(campaign, encounter.state),
    });
  } catch (cause) {
    return failure(cause);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const uid = await requireUser(request);
    let command;
    try {
      command = parsePrepCommand(await request.json());
    } catch (cause) {
      throw new HttpError(
        400,
        cause instanceof Error ? cause.message : "Comando inválido.",
      );
    }
    const { encounterId } = await params;
    const db = getAdminDb();
    const result = await db.runTransaction(async (tx) => {
      await assertAccountNotUnderErasure(db, uid, tx);
      const read: Read = (ref) => tx.get(ref);
      const encounter = await requireGmEncounter(db, read, encounterId, uid, tx);
      if (encounter.status !== "active")
        throw new Error("A preparação requer um encontro ativo.");
      const campaign = await readCampaign(db, read, command.campaignId);
      requireGmCampaign(campaign, uid);
      const audit = await prepareCombatAudit(tx, db.collection("encounters").doc(encounterId), encounter,
        { state: encounter.state, session: encounter.session }, { uid, isAdministrator: true },
        "gm-prep-" + command.action, request, command, (status, message) => new HttpError(status, message),
        { privateRecord: true });
      if (command.action === "save-npc") {
        if (!canUseCampaignNpcSheet(campaign, uid, uid, command.draft.sheetId))
          throw new HttpError(
            403,
            "A ficha não está vinculada ao GM nesta campanha.",
          );
        const sheet = await readSheet(db, read, uid, command.draft.sheetId);
        const template = createNpcTemplate(campaign, uid, command.draft, sheet);
        const ref = templateRef(db, campaign.id, uid, sheet.id);
        const before = audit ? (await read(ref)).data() : undefined;
        tx.set(ref, template);
        if (audit && !isDeepStrictEqual(before, template)) audit.record({}, true);
        return { template };
      }
      const ref = db.collection("gmEncounterPrep").doc(encounterId);
      const prior = from<EncounterPrep>(await read(ref));
      const current = prepareEncounter(prior, campaign, encounter.state);
      if (command.action === "save-obstacle") {
        const prep = saveObstacleToPrep(current, command.obstacle);
        tx.set(ref, prep);
        if (!isDeepStrictEqual(prior, prep)) audit.record({}, true);
        return { prep };
      }
      const template = from<NpcTemplate>(
        await read(templateRef(db, campaign.id, uid, command.sheetId)),
      );
      if (!template)
        throw new HttpError(404, "Salve o modelo de NPC antes de vinculá-lo.");
      const prep = attachNpcToPrep(
        current,
        campaign,
        encounter.state,
        uid,
        command.participantId,
        template,
      );
      const sheet = await readSheet(db, read, uid, command.sheetId);
      if (template.sheetVersion !== sheet.version)
        throw new Error("A ficha mudou; atualize o modelo antes de vincular.");
      tx.set(ref, prep);
      if (!isDeepStrictEqual(prior, prep)) audit.record({}, true);
      return { prep };
    });
    return NextResponse.json(result);
  } catch (cause) {
    return failure(cause);
  }
}
