import { projectOwnAttackDice, scheduleOwnDice } from "../../actor-attack-dice";
import { prepareCombatAudit } from "../../combat-audit";
import { createRetryStableD20 } from "@/modules/check-resolution/application/retry-stable-d20";
import type { Transaction } from "firebase-admin/firestore";
import { authorizeGmActiveTurnSheet, readGmTurnVersion, readOptionalGmTabletopSheet, TABLETOP_GM_SHEET_UNAVAILABLE } from "@/lib/tabletop-gm-active-sheet";
import { assertTableAccess } from "../../private-table-access";
import { settleHostedEnhancedTraitSession } from "../../hosted-enhanced-traits";
import { reconcileSustainedEncounterEffects } from "@/modules/encounter-session-state/application/reconcile-sustained-personal-effects";
import { assertAccountNotUnderErasure, assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { projectEncounterPowerOptions } from "@/modules/encounter-session-state/application/project-encounter-power-options";
import {
  assertEncounterMutationAllowed,
  InterposePendingError,
} from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { projectDynamicPowers } from "@/modules/power-uses/domain/dynamic-alternate-effects";
import { prepareEncounterArchiveCapture } from "@/lib/encounter-archive/storage";
import { NextResponse } from "next/server";
import { canUseOwnLinkedAction } from "@/lib/own-linked-action-access";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import type { CharacterDocument } from "@/lib/types/character";
import {
  getActiveEncounterParticipantIdForUser,
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  createCharacterNullifyBroadAuthorization,
  executeCharacterNullify,
  listCharacterNullifyOptions,
} from "@/modules/encounter-session-state";
import type { SessionState } from "@/modules/session-state";
import type {
  EncounterDocument,
  EncounterNullifyAttackOptions,
  ExecuteEncounterNullifyInput,
} from "@/services/repository/encounter-repo";

export const runtime = "nodejs";

class EncounterNullifyHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function verifyRequest(request: Request) {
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

function mapStoredEncounter(
  id: string,
  data: FirebaseFirestore.DocumentData,
): EncounterDocument {
  return {
    id,
    adminId: String(data.adminId ?? ""),
    ...(data.tabletop === true ? { tabletop: true as const } : {}),
    title: String(data.title ?? "Encontro"),
    participantUserIds: Array.isArray(data.participantUserIds)
      ? data.participantUserIds.filter(
          (value: unknown): value is string => typeof value === "string",
        )
      : [],
    state: data.state as EncounterState,
    ...(data.session === undefined
      ? {}
      : { session: data.session as SessionState }),
    status: data.status === "ended" ? "ended" : "active",
    version: Number(data.version ?? 1),
    createdAt: data.createdAt?.toDate?.() ?? new Date(),
    updatedAt: data.updatedAt?.toDate?.() ?? new Date(),
  };
}

function serializeEncounter(document: EncounterDocument) {
  return {
    ...document,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}

function requiredText(value: unknown, message: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(message);
  }
  return value.trim();
}

function parseNullifyInput(value: unknown): ExecuteEncounterNullifyInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Entrada de Nulificar inválida");
  }
  const input = value as Record<string, unknown>;
  // prettier-ignore
  const allowedFields = new Set(["powerId", "effectId", "targetId", "targetPowerId", "targetEffectId"]);
  if (Object.keys(input).some((field) => !allowedFields.has(field))) {
    throw new Error("O ataque de Nulificar contém campos não permitidos");
  }
  if (Object.keys(input).length !== allowedFields.size) {
    throw new Error(
      "O ataque de Nulificar exige poder, efeito, alvo, poder alvo e efeito alvo",
    );
  }
  return {
    powerId: requiredText(input.powerId, "O poder de Nulificar é obrigatório"),
    effectId: requiredText(
      input.effectId,
      "O efeito de Nulificar é obrigatório",
    ),
    targetId: requiredText(input.targetId, "O alvo de Nulificar é obrigatório"),
    targetPowerId: requiredText(
      input.targetPowerId,
      "O poder alvo de Nulificar é obrigatório",
    ),
    targetEffectId: requiredText(
      input.targetEffectId,
      "O efeito alvo de Nulificar é obrigatório",
    ),
  };
}

function assertSession(current: EncounterDocument): asserts current is EncounterDocument & { session: SessionState } {
  if (!current.session) throw new EncounterNullifyHttpError(409, "Este encontro legado não possui estado de combate persistido");
}

function assertActionContext(
  current: EncounterDocument,
  userId: string,
  isAdministrator: boolean,
): asserts current is EncounterDocument & { session: SessionState } {
  if (current.status !== "active") {
    throw new EncounterNullifyHttpError(409, "O encontro não está ativo");
  }
  if (!current.session) {
    throw new EncounterNullifyHttpError(
      409,
      "Este encontro legado não possui estado de combate persistido",
    );
  }
  const actorId = getActiveEncounterParticipantIdForUser(current.state, userId);
  if (!actorId) {
    throw new EncounterNullifyHttpError(
      403,
      "Somente o participante do turno atual pode executar Nulificar",
    );
  }
  if (!canUseOwnLinkedAction(current, userId, isAdministrator)) {
    throw new EncounterNullifyHttpError(403, "Participante fora do encontro");
  }
  const actor = current.state.participants[actorId];
  if (!actor?.characterId) {
    throw new EncounterNullifyHttpError(
      409,
      "O participante ativo não possui uma ficha vinculada",
    );
  }
  if (!current.session.participants[actorId]) {
    throw new EncounterNullifyHttpError(
      409,
      "O participante ativo não possui estado de sessão",
    );
  }
}

function getTargetParticipants(
  current: EncounterDocument & { session: SessionState },
  actorId: string,
): Array<{ participantId: string; label: string }> {
  return current.state.initiativeOrder.flatMap((participantId) => {
    if (participantId === actorId) return [];
    const participant = current.state.participants[participantId];
    if (!participant?.characterId) return [];
    if (!current.session.participants[participantId]) return [];
    return [{ participantId, label: participant.label }];
  });
}

function mapCharacterSnapshot(
  id: string,
  data: FirebaseFirestore.DocumentData,
): CharacterDocument {
  return mapFirestoreToCharacter(id, data);
}

async function loadCharacter(
  db: FirebaseFirestore.Firestore,
  ownerId: string,
  characterId: string,
): Promise<CharacterDocument> {
  const snapshot = await db
    .collection("users")
    .doc(ownerId)
    .collection("characters")
    .doc(characterId)
    .get();
  if (!snapshot.exists) {
    throw new EncounterNullifyHttpError(
      404,
      "Ficha vinculada ao encontro não encontrada",
    );
  }
  const character = mapCharacterSnapshot(snapshot.id, snapshot.data()!);
  if (character.id !== characterId || character.userId !== ownerId) {
    throw new EncounterNullifyHttpError(
      409,
      "A ficha vinculada ao encontro é inválida",
    );
  }
  return character;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ encounterId: string }> },
) {
  const user = await verifyRequest(request);
  if (!user) {
    return NextResponse.json(
      { message: "Usuário não autenticado" },
      { status: 401 },
    );
  }

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const failure = (status: number, message: string) => new EncounterNullifyHttpError(status, message);
    const gmTurnVersion = readGmTurnVersion(request, failure);
    const ref = db.collection("encounters").doc(encounterId);
    const readSource = async (transaction?: Transaction) => {
      const snapshot = transaction ? await transaction.get(ref) : await ref.get();
      if (!snapshot.exists) throw failure(404, "Encontro não encontrado");
      await assertTableAccess(db, transaction, snapshot.data(), user, () => failure(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
      if (gmTurnVersion !== undefined && transaction) {
        const scope = await authorizeGmActiveTurnSheet(db, transaction, current, user, gmTurnVersion, failure);
        return { current: { ...current, session: scope.session }, actorId: scope.participantId,
          sheet: mapFirestoreToCharacter(scope.sheet.id, scope.sheet.data() ?? {}) };
      }
      assertActionContext(current, user.uid, user.isAdministrator);
      const actorId = getActiveEncounterParticipantIdForUser(current.state, user.uid)!;
      const characterId = current.state.participants[actorId].characterId!;
      return { current, actorId, sheet: await loadCharacter(db, user.uid, characterId) };
    };
    const { current, actorId, sheet } = gmTurnVersion === undefined ? await readSource()
      : await db.runTransaction(readSource, { readOnly: true });
    const actorCharacter = projectEncounterPowerOptions(current.state, current.session, actorId, sheet);

    const readTargets = async (transaction?: Transaction) => {
      const targets = [];
      for (const target of getTargetParticipants(current, actorId)) {
        const participant = current.state.participants[target.participantId]!;
        const owner = getEncounterParticipantUserId(participant);
        let character;
        if (transaction) {
          const eligible = await readOptionalGmTabletopSheet(db, transaction, user.uid, owner, participant.characterId!);
          if (!eligible) continue;
          character = mapFirestoreToCharacter(eligible.id, eligible.data() ?? {});
        } else {
          character = await loadCharacter(db, owner, participant.characterId!);
        }
        targets.push({ ...target,
          character: projectEncounterPowerOptions(current.state, current.session, target.participantId, character) });
      }
      return targets;
    };
    const targets = gmTurnVersion === undefined ? await readTargets() : await db.runTransaction(readTargets, { readOnly: true });
    const derived = listCharacterNullifyOptions(actorCharacter, targets, {
      session: current.session,
      allowBroad: current.adminId.trim() !== "",
    });
    const options: EncounterNullifyAttackOptions = {
      actorId,
      attacks: derived.attacks,
      targets: derived.targets,
    };
    return NextResponse.json({ options }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) {
    if (cause instanceof EncounterNullifyHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Nullify options failed", cause);
    return NextResponse.json(
      { message: "Não foi possível consultar os ataques de Nulificar" },
      { status: 500 },
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ encounterId: string }> },
) {
  const user = await verifyRequest(request);
  if (!user) {
    return NextResponse.json(
      { message: "Usuário não autenticado" },
      { status: 401 },
    );
  }

  let input: ExecuteEncounterNullifyInput;
  try {
    input = parseNullifyInput(await request.json());
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const failure = (status: number, message: string) => new EncounterNullifyHttpError(status, message);
    const gmTurnVersion = readGmTurnVersion(request, failure);
    const encounterReference = db.collection("encounters").doc(encounterId);
    const rollForAttempt = createRetryStableD20();

    const execution = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const encounterSnapshot = await transaction.get(encounterReference);
      if (!encounterSnapshot.exists) {
        throw new EncounterNullifyHttpError(404, "Encontro não encontrado");
      }
      await assertTableAccess(db, transaction, encounterSnapshot.data(), user, () => new EncounterNullifyHttpError(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(
        encounterSnapshot.id,
        encounterSnapshot.data() ?? {},
      );
      const audit = await prepareCombatAudit(transaction, encounterReference, current, encounterSnapshot.data() ?? {},
        user, "nullify", request, input, (status, message) => new EncounterNullifyHttpError(status, message));
      await assertAccountsNotUnderErasure(db, [...current.participantUserIds, user.uid], transaction);
      const captureArchive = await prepareEncounterArchiveCapture(
        db,
        transaction,
        current,
        user.uid,
        "nullify",
      );
      const scope = gmTurnVersion === undefined ? undefined
        : await authorizeGmActiveTurnSheet(db, transaction, current, user, gmTurnVersion, failure);
      if (!scope) assertActionContext(current, user.uid, user.isAdministrator);
      assertSession(current);
      const ownerId = scope?.ownerId ?? user.uid;
      assertEncounterMutationAllowed(current.state);

      const actorId = scope?.participantId ?? getActiveEncounterParticipantIdForUser(
        current.state,
        user.uid,
      );
      if (!actorId)
        throw new EncounterNullifyHttpError(
          403,
          "Participante fora do encontro",
        );
      const actor = current.state.participants[actorId];
      const target = current.state.participants[input.targetId];
      if (input.targetId === actorId || !target?.characterId) {
        throw new EncounterNullifyHttpError(400, "Alvo de Nulificar inválido");
      }
      if (!current.session.participants[input.targetId]) {
        throw new EncounterNullifyHttpError(
          409,
          "O alvo não possui estado de sessão",
        );
      }

      if (current.session) current.session = await settleHostedEnhancedTraitSession(db, transaction, current, current.session);
      const actorCharacterReference = db
        .collection("users")
        .doc(ownerId)
        .collection("characters")
        .doc(actor.characterId!);
      const targetOwner = getEncounterParticipantUserId(target);
      const targetCharacterSnapshot = scope
        ? await readOptionalGmTabletopSheet(db, transaction, user.uid, targetOwner, target.characterId)
        : await transaction.get(db.collection("users").doc(targetOwner).collection("characters").doc(target.characterId));
      if (!targetCharacterSnapshot) throw failure(403, TABLETOP_GM_SHEET_UNAVAILABLE);
      const actorCharacterSnapshot = scope?.sheet ?? await transaction.get(actorCharacterReference);
      if (!actorCharacterSnapshot.exists || !targetCharacterSnapshot.exists) {
        throw new EncounterNullifyHttpError(
          404,
          "Uma das fichas vinculadas a Nulificar não foi encontrada",
        );
      }

      const actorCharacter = projectDynamicPowers(
        current.state,
        actorId,
        mapCharacterSnapshot(
          actorCharacterSnapshot.id,
          actorCharacterSnapshot.data()!,
        ),
      );
      const targetCharacter = mapCharacterSnapshot(
        targetCharacterSnapshot.id,
        targetCharacterSnapshot.data()!,
      );
      if (
        actorCharacter.id !== actor.characterId ||
        actorCharacter.userId !== ownerId ||
        targetCharacter.id !== target.characterId ||
        targetCharacter.userId !== getEncounterParticipantUserId(target)
      ) {
        throw new EncounterNullifyHttpError(
          409,
          "Uma das fichas vinculadas a Nulificar é inválida",
        );
      }

      const actorPower = actorCharacter.powers.find(
        (power) => power.id === input.powerId,
      );
      const broadAuthorization =
        actorPower === undefined
          ? undefined
          : createCharacterNullifyBroadAuthorization(
              current.adminId,
              actorPower,
              input.effectId,
              projectEncounterPowerOptions(current.state, current.session, input.targetId, targetCharacter),
              input.targetPowerId,
              input.targetEffectId,
            );

      let result;
      try {
        result = executeCharacterNullify(
          current.state,
          current.session,
          {
            actorId,
            targetId: input.targetId,
            powerId: input.powerId,
            effectId: input.effectId,
            targetPowerId: input.targetPowerId,
            targetEffectId: input.targetEffectId,
            actorCharacter,
            targetCharacter,
            ...(broadAuthorization === undefined ? {} : { broadAuthorization }),
          },
          audit.roll(rollForAttempt()),
        );
      } catch (cause) {
        throw new EncounterNullifyHttpError(
          400,
          cause instanceof Error
            ? cause.message
            : "Ataque de Nulificar inválido",
        );
      }

      const objectEffects = reconcileSustainedEncounterEffects(result.encounter, result.session);
      const updated: EncounterDocument = {
        ...current,
        state: objectEffects.encounter,
        session: objectEffects.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
      captureArchive(updated);
      const persisted = {
        state: updated.state,
        session: updated.session,
        version: updated.version,
        updatedAt: updated.updatedAt,
      };
      audit.record(persisted);
      transaction.update(encounterReference, persisted);
      return { encounter: updated, summary: result.summary,
        presentation: updated.tabletop ? (projectOwnAttackDice(result.engine, actorId)) : undefined };
    });

    if ("presentation" in execution) scheduleOwnDice(encounterReference, user, execution.encounter, execution.presentation);
    return NextResponse.json({
      encounter: serializeEncounter(execution.encounter),
      summary: execution.summary,
    });
  } catch (cause) {
    if (cause instanceof InterposePendingError) {
      return NextResponse.json({ message: cause.message }, { status: 409 });
    }
    if (cause instanceof EncounterNullifyHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Nullify execution failed", cause);
    return NextResponse.json(
      { message: "Não foi possível executar Nulificar" },
      { status: 500 },
    );
  }
}
