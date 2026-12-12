import { tabletopDiceAvailable } from "../../tabletop-dice-receipts";
import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import { assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { createHash, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import {
  decideLuckRoll,
  luckClientRoll,
  luckRank,
  luckRound,
  matchesOpenRoll,
  parseLuckCommand,
  type LuckAdventure,
  type LuckBinding,
  type LuckPool,
  type LuckRoll,
} from "@/modules/luck/luck";
import type { Campaign } from "@/modules/campaigns";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { campaignFromDocument } from "../../../campaigns/campaign-api";
import { mapStoredEncounter } from "../../encounter-document";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };
type Database = ReturnType<typeof getAdminDb>;
type Reader = <T = FirebaseFirestore.DocumentData>(
  ref: FirebaseFirestore.DocumentReference<T>,
) => Promise<FirebaseFirestore.DocumentSnapshot<T>>;
class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
function reply(cause: unknown) {
  return NextResponse.json(
    {
      message:
        cause instanceof Error ? cause.message : "Falha ao executar Sorte.",
    },
    { status: cause instanceof HttpError ? cause.status : 409 },
  );
}
async function uidFor(request: Request) {
  const bearer = request.headers
    .get("Authorization")
    ?.match(/^Bearer (\S+)$/)?.[1];
  if (bearer) {
    try {
      return (await verifyIdToken(bearer)).uid;
    } catch {
      /* invalid token */
    }
  }
  throw new HttpError(401, "Autenticação necessária.");
}
function key(...parts: string[]) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}
function optional<T>(snapshot: FirebaseFirestore.DocumentSnapshot) {
  return snapshot.exists ? (snapshot.data() as T) : undefined;
}
function member(campaign: Campaign, uid: string) {
  return campaign.members.find((entry) => entry.userId === uid);
}
function requireCampaignGm(campaign: Campaign, uid: string) {
  if (member(campaign, uid)?.role !== "administrator")
    throw new HttpError(
      403,
      "Somente o GM da campanha pode gerenciar sua aventura.",
    );
}
function requireGm(encounter: EncounterDocument, uid: string) {
  if (encounter.adminId !== uid)
    throw new HttpError(
      403,
      "Somente o GM deste encontro pode preparar testes de Sorte.",
    );
}
async function readCampaign(
  db: Database,
  read: Reader,
  id: string,
): Promise<Campaign> {
  const snapshot = await read(db.collection("campaigns").doc(id));
  if (!snapshot.exists) throw new HttpError(404, "Campanha não encontrada.");
  return campaignFromDocument(snapshot.id, snapshot.data()!);
}
async function readEncounter(
  db: Database,
  read: Reader,
  id: string,
  uid: string,
  tx?: FirebaseFirestore.Transaction,
) {
  const snapshot = await read(db.collection("encounters").doc(id));
  if (!snapshot.exists) throw new HttpError(404, "Encontro não encontrado.");
  await assertTableAccess(db, tx, snapshot.data(), { uid }, () => new HttpError(404, "Encontro não encontrado."), snapshot.data()?.adminId === uid);
  const encounter = mapStoredEncounter(id, snapshot.data()!);
  if (encounter.adminId !== uid && !encounter.participantUserIds.includes(uid))
    throw new HttpError(403, "Sem acesso ao encontro.");
  return encounter;
}
function owningSheet(
  encounter: EncounterDocument,
  campaign: Campaign,
  participantId: string,
) {
  const participant = Object.hasOwn(encounter.state.participants, participantId)
    ? encounter.state.participants[participantId]
    : undefined;
  if (!participant?.characterId || participant.kind === "object")
    throw new HttpError(409, "Um personagem com ficha é necessário.");
  const ownerId = getEncounterParticipantUserId(participant);
  const characterId = participant.characterId;
  if (!member(campaign, ownerId)?.characterIds.includes(characterId))
    throw new HttpError(403, "A ficha não está vinculada a esta campanha.");
  return { ownerId, characterId };
}
async function rankFor(
  db: Database,
  read: Reader,
  adventure: LuckAdventure,
  ownerId: string,
  characterId: string,
) {
  const snapshot = await read(
    db
      .collection("users")
      .doc(ownerId)
      .collection("characters")
      .doc(characterId),
  );
  if (!snapshot.exists) throw new HttpError(404, "Ficha não encontrada.");
  const character = mapFirestoreToCharacter(snapshot.id, snapshot.data()!);
  if (character.userId !== ownerId || character.id !== characterId)
    throw new HttpError(409, "Ficha inválida.");
  return luckRank(character.advantages, adventure.seriesPowerLevel);
}

export async function GET(request: Request, { params }: Context) {
  try {
    const uid = await uidFor(request);
    const { encounterId } = await params;
    const db = getAdminDb();
    const read: Reader = (ref) => ref.get();
    const encounter = await readEncounter(db, read, encounterId, uid);
    const binding = optional<LuckBinding>(
      await read(db.collection("encounterLuck").doc(encounterId)),
    );
    const campaigns =
      encounter.adminId === uid
        ? await Promise.all(
            (
              await db
                .collection("campaigns")
                .where("memberUserIds", "array-contains", uid)
                .get()
            ).docs
              .map((snapshot) =>
                campaignFromDocument(snapshot.id, snapshot.data()),
              )
              .filter((entry) => member(entry, uid)?.role === "administrator")
              .map(async ({ id, name }) => ({
                id,
                name,
                current:
                  optional<LuckAdventure>(
                    await read(db.collection("campaignLuck").doc(id)),
                  ) ?? null,
              })),
          )
        : [];
    if (!binding)
      return NextResponse.json({ campaigns, binding: null, roll: null });
    const ref = db.collection("campaignLuck").doc(binding.campaignId);
    const [current, campaign] = await Promise.all([
      read(ref).then(optional<LuckAdventure>),
      readCampaign(db, read, binding.campaignId),
    ]);
    if (!member(campaign, uid))
      throw new HttpError(403, "Sem acesso à campanha da aventura.");
    const active =
      current?.id === binding.adventureId && encounter.status === "active";
    const scope = ref.collection("adventures").doc(binding.adventureId);
    const roll = binding.currentRollId
      ? optional<LuckRoll>(
          await read(
            scope
              .collection("rolls")
              .doc(key(encounterId, binding.currentRollId)),
          ),
        )
      : undefined;
    let view;
    if (roll && (roll.ownerId === uid || encounter.adminId === uid)) {
      const pool = optional<LuckPool>(
        await read(
          scope.collection("pools").doc(key(roll.ownerId, roll.characterId)),
        ),
      );
      const adventure = optional<LuckAdventure>(await read(scope));
      if (pool && adventure) {
        const rank =
          roll.ownerId === uid
            ? await rankFor(
                db,
                read,
                adventure,
                roll.ownerId,
                roll.characterId,
              ).catch(() => 0)
            : pool.startingRank;
        view = luckClientRoll(roll, pool, rank);
        view.canSpend &&=
          active &&
          roll.ownerId === uid &&
          roll.roundKey === luckRound(encounterId, encounter.state.round) &&
          encounter.state.activeParticipantId === roll.participantId;
      }
    }
    return NextResponse.json({
      campaigns,
      binding,
      active,
      roll: view ?? null,
    });
  } catch (cause) {
    return reply(cause);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const uid = await uidFor(request);
    const { encounterId } = await params;
    let command;
    try {
      command = parseLuckCommand(await request.json());
    } catch (cause) {
      throw new HttpError(
        400,
        cause instanceof Error ? cause.message : "Comando inválido.",
      );
    }
    const db = getAdminDb();
    // A transaction retry keeps the same physical roll; request replays do not roll.
    let die: number | undefined;
    const rollD20 = () => (die ??= randomInt(1, 21));
    const response = await db.runTransaction(async (tx) => {
      await assertAccountNotUnderErasure(db, uid, tx);
      const read: Reader = (ref) => tx.get(ref);
      const encounter = await readEncounter(db, read, encounterId, uid, tx);
      if (encounter.state.standaloneAdventure)
        throw new HttpError(409, "Este mapa pertence a uma aventura independente.");
      const audit = await prepareCombatAudit(tx, db.collection("encounters").doc(encounterId), encounter,
        { state: encounter.state, session: encounter.session }, { uid, isAdministrator: encounter.adminId === uid },
        "luck-" + command.action, request, command, (status, message) => new HttpError(status, message), { privateRecord: true });
      const bindingRef = db.collection("encounterLuck").doc(encounterId);
      const binding = optional<LuckBinding>(await read(bindingRef));
      if (command.action === "start" || command.action === "bind") {
        if (encounter.hiddenFromOtherAdmins) throw new HttpError(409, "Não é possível vincular uma mesa oculta à campanha.");
        requireGm(encounter, uid);
        const campaign = await readCampaign(db, read, command.campaignId);
        requireCampaignGm(campaign, uid);
        const currentRef = db.collection("campaignLuck").doc(campaign.id);
        const current = optional<LuckAdventure>(await read(currentRef));
        if (command.action === "start") {
          const adventureRef = currentRef
            .collection("adventures")
            .doc(command.id);
          const existing = optional<LuckAdventure>(await read(adventureRef));
          if (existing) {
            if (existing.seriesPowerLevel !== command.seriesPowerLevel)
              throw new Error("Identificador de aventura já utilizado.");
            return { adventure: existing, replay: true };
          }
          if (encounter.status !== "active" || binding)
            throw new Error(
              "Abra a nova aventura a partir de um encontro ativo ainda não vinculado.",
            );
          if ((current?.id ?? null) !== command.expectedAdventureId)
            throw new Error(
              "A aventura atual mudou. Consulte a campanha novamente.",
            );
          const adventure = {
            id: command.id,
            seriesPowerLevel: command.seriesPowerLevel,
          };
          tx.create(adventureRef, adventure);
          tx.set(currentRef, adventure);
          audit.record({}, true);
          return { adventure };
        }
        if (binding) {
          if (
            binding.campaignId === campaign.id &&
            binding.adventureId === command.adventureId
          )
            return { binding, replay: true };
          throw new Error("Este encontro já está vinculado a uma aventura.");
        }
        if (
          encounter.status !== "active" ||
          current?.id !== command.adventureId
        )
          throw new Error("Selecione a aventura aberta desta campanha.");
        const linked = {
          campaignId: campaign.id,
          adventureId: command.adventureId,
        };
        tx.create(bindingRef, linked);
        audit.record({}, true);
        return { binding: linked };
      }
      if (!binding)
        throw new Error("O GM precisa vincular este encontro a uma aventura.");
      const campaign = await readCampaign(db, read, binding.campaignId);
      if (!member(campaign, uid))
        throw new HttpError(403, "Sem acesso à campanha.");
      const currentRef = db.collection("campaignLuck").doc(campaign.id);
      const scope = currentRef
        .collection("adventures")
        .doc(binding.adventureId);
      const [currentSnapshot, adventureSnapshot] = await Promise.all([
        read(currentRef),
        read(scope),
      ]);
      const adventure = optional<LuckAdventure>(adventureSnapshot);
      if (!adventure) throw new Error("Aventura não encontrada.");
      const active =
        optional<LuckAdventure>(currentSnapshot)?.id === binding.adventureId &&
        encounter.status === "active" &&
        encounter.state.started &&
        Number.isSafeInteger(encounter.state.round) &&
        encounter.state.round > 0;
      const roundKey = luckRound(encounterId, encounter.state.round);
      const rollRef = scope
        .collection("rolls")
        .doc(key(encounterId, command.id));
      const previous = optional<LuckRoll>(await read(rollRef));
      if (command.action === "open") {
        requireGm(encounter, uid);
        requireCampaignGm(campaign, uid);
        if (previous && !matchesOpenRoll(previous, command, uid))
          throw new Error("Identificador de teste já utilizado.");
        if (
          !previous &&
          (!active ||
            encounter.state.activeParticipantId !== command.participantId)
        )
          throw new Error(
            "Abra o teste no turno atual de um personagem da campanha.",
          );
        const { ownerId, characterId } = owningSheet(
          encounter,
          campaign,
          command.participantId,
        );
        const rank = await rankFor(db, read, adventure, ownerId, characterId);
        const poolRef = scope
          .collection("pools")
          .doc(key(ownerId, characterId));
        const storedPool = optional<LuckPool>(await read(poolRef));
        if (previous && storedPool)
          return { roll: luckClientRoll(previous, storedPool, rank) };
        if (rank < 1)
          throw new Error("A ficha não possui Sorte válida para esta série.");
        if (binding.currentRollId) {
          const latest = optional<LuckRoll>(
            await read(
              scope
                .collection("rolls")
                .doc(key(encounterId, binding.currentRollId)),
            ),
          );
          if (
            latest &&
            !latest.decision &&
            latest.roundKey === roundKey &&
            latest.participantId === command.participantId
          )
            throw new Error("Já há um teste aberto para o personagem.");
        }
        const pool = storedPool ?? { startingRank: rank, spentRounds: [] };
        const opened: LuckRoll = {
          id: command.id,
          participantId: command.participantId,
          label: command.label,
          modifier: command.modifier,
          difficulty: command.difficulty,
          gmId: uid,
          ownerId,
          characterId,
          roundKey,
          initialD20: audit.roll(rollD20)(),
        };
        if (!storedPool) tx.create(poolRef, pool);
        tx.create(rollRef, opened);
        tx.update(bindingRef, { currentRollId: command.id });
        audit.record({}, true);
        return { roll: luckClientRoll(opened, pool, rank),
          ...(encounter.tabletop && tabletopDiceAvailable() ? { presentationD20: opened.initialD20 } : {}) };
      }
      if (!previous) throw new HttpError(404, "Teste não encontrado.");
      if (previous.ownerId !== uid)
        throw new HttpError(
          403,
          "Somente o jogador titular pode decidir este teste.",
        );
      const poolRef = scope
        .collection("pools")
        .doc(key(previous.ownerId, previous.characterId));
      const pool = optional<LuckPool>(await read(poolRef));
      if (!pool) throw new Error("Saldo de Sorte não encontrado.");
      if (previous.decision) {
        const replay = decideLuckRoll(
          previous,
          pool,
          {
            userId: uid,
            roundKey,
            activeParticipantId: encounter.state.activeParticipantId,
            decision: command.action,
            rank: pool.startingRank,
          },
          rollD20,
        );
        return {
          roll: luckClientRoll(replay.roll, replay.pool, pool.startingRank),
          replay: true,
        };
      }
      if (!active || binding.currentRollId !== previous.id)
        throw new Error("A janela para este teste terminou.");
      const { ownerId, characterId } = owningSheet(
        encounter,
        campaign,
        previous.participantId,
      );
      if (ownerId !== uid || characterId !== previous.characterId)
        throw new HttpError(
          403,
          "A ficha deste teste não pertence ao jogador atual.",
        );
      const rank =
        command.action === "luck"
          ? await rankFor(db, read, adventure, ownerId, characterId)
          : pool.startingRank;
      const result = decideLuckRoll(
        previous,
        pool,
        {
          userId: uid,
          roundKey,
          activeParticipantId: encounter.state.activeParticipantId,
          decision: command.action,
          rank,
        },
        audit.roll(rollD20),
      );
      if (result.pool !== pool) tx.set(poolRef, result.pool);
      tx.set(rollRef, result.roll);
      audit.record({}, true);
      return { roll: luckClientRoll(result.roll, result.pool, rank),
        ...(encounter.tabletop && tabletopDiceAvailable() && command.action === "luck" &&
          result.roll.rerolledD20 !== undefined ? { presentationD20: result.roll.rerolledD20 } : {}) };
    });
    return NextResponse.json(response);
  } catch (cause) {
    return reply(cause);
  }
}
