import { assertPrivateTableAccess } from "../../private-table-access";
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

function randomD20(): number {
  return Math.floor(Math.random() * 20) + 1;
}

function fixedRoller(values: readonly number[]) {
  let index = 0;
  return () => {
    const value = values[index];
    index += 1;
    if (value === undefined) {
      throw new Error(
        "A resolução consumiu mais rolagens do que o fluxo suporta",
      );
    }
    return value;
  };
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
    const encounterSnapshot = await db
      .collection("encounters")
      .doc(encounterId)
      .get();
    if (!encounterSnapshot.exists) {
      throw new EncounterNullifyHttpError(404, "Encontro não encontrado");
    }

    await assertPrivateTableAccess(db, undefined, encounterSnapshot.data(), user, () => new EncounterNullifyHttpError(404, "Encontro não encontrado"));
    const current = mapStoredEncounter(
      encounterSnapshot.id,
      encounterSnapshot.data() ?? {},
    );
    assertActionContext(current, user.uid, user.isAdministrator);
    const actorId = getActiveEncounterParticipantIdForUser(
      current.state,
      user.uid,
    );
    if (!actorId)
      throw new EncounterNullifyHttpError(403, "Participante fora do encontro");
    const actor = current.state.participants[actorId];
    const actorCharacter = projectEncounterPowerOptions(
      current.state,
      current.session,
      actorId,
      await loadCharacter(db, user.uid, actor.characterId!),
    );
    const targets = await Promise.all(
      getTargetParticipants(current, actorId).map(async (target) => {
        const participant = current.state.participants[target.participantId]!;
        return {
          ...target,
          character: projectEncounterPowerOptions(
            current.state, current.session, target.participantId,
            await loadCharacter(db, getEncounterParticipantUserId(participant), participant.characterId!),
          ),
        };
      }),
    );
    const derived = listCharacterNullifyOptions(actorCharacter, targets, {
      session: current.session,
      allowBroad: current.adminId.trim() !== "",
    });
    const options: EncounterNullifyAttackOptions = {
      actorId,
      attacks: derived.attacks,
      targets: derived.targets,
    };
    return NextResponse.json({ options });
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
    const encounterReference = db.collection("encounters").doc(encounterId);
    const checkRolls = Array.from({ length: 3 }, randomD20);

    const execution = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const encounterSnapshot = await transaction.get(encounterReference);
      if (!encounterSnapshot.exists) {
        throw new EncounterNullifyHttpError(404, "Encontro não encontrado");
      }
      await assertPrivateTableAccess(db, transaction, encounterSnapshot.data(), user, () => new EncounterNullifyHttpError(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(
        encounterSnapshot.id,
        encounterSnapshot.data() ?? {},
      );
      await assertAccountsNotUnderErasure(db, [...current.participantUserIds, user.uid], transaction);
      const captureArchive = await prepareEncounterArchiveCapture(
        db,
        transaction,
        current,
        user.uid,
        "nullify",
      );
      assertActionContext(current, user.uid, user.isAdministrator);
      assertEncounterMutationAllowed(current.state);

      const actorId = getActiveEncounterParticipantIdForUser(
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
        .doc(user.uid)
        .collection("characters")
        .doc(actor.characterId!);
      const targetCharacterReference = db
        .collection("users")
        .doc(getEncounterParticipantUserId(target))
        .collection("characters")
        .doc(target.characterId);
      const [actorCharacterSnapshot, targetCharacterSnapshot] =
        await Promise.all([
          transaction.get(actorCharacterReference),
          transaction.get(targetCharacterReference),
        ]);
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
        actorCharacter.userId !== user.uid ||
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
          fixedRoller(checkRolls),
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
      transaction.update(encounterReference, {
        state: updated.state,
        session: updated.session,
        version: updated.version,
        updatedAt: updated.updatedAt,
      });
      return { encounter: updated, summary: result.summary };
    });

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
