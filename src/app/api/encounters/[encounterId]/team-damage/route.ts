import { assertPrivateTableAccess } from "../../private-table-access";
import { settleHostedEnhancedTraitSession } from "../../hosted-enhanced-traits";
import { settleHostedImmortality } from "../../hosted-immortality";
import { reconcileSustainedEncounterEffects } from "@/modules/encounter-session-state/application/reconcile-sustained-personal-effects";
import { createRetryStableD20 } from "@/modules/check-resolution/application/retry-stable-d20";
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
  hasEncounterParticipant,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  executeCharacterTeamDamageAttack,
  listCharacterTeamDamageOptions,
} from "@/modules/encounter-session-state";
import type { SessionState } from "@/modules/session-state";
import type {
  EncounterDocument,
  EncounterTeamDamageAttackOptions,
  ExecuteEncounterTeamDamageInput,
} from "@/services/repository/encounter-repo";

export const runtime = "nodejs";

class EncounterTeamDamageHttpError extends Error {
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

function parseTeamDamageInput(value: unknown): ExecuteEncounterTeamDamageInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Entrada do Team Attack com Dano inválida");
  }
  const input = value as Record<string, unknown>;
  const allowedFields = new Set(["targetId", "members"]);
  if (Object.keys(input).some((field) => !allowedFields.has(field))) {
    throw new Error("O Team Attack com Dano contém campos não permitidos");
  }
  if (Object.keys(input).length !== allowedFields.size) {
    throw new Error("O Team Attack com Dano exige alvo e membros");
  }
  if (!Array.isArray(input.members)) {
    throw new Error("Os membros do Team Attack com Dano devem ser uma lista");
  }
  const members = input.members.map((value, index) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error(`O membro ${index + 1} do Team Attack é inválido`);
    }
    const member = value as Record<string, unknown>;
    const memberFields = new Set([
      "participantId",
      "powerId",
      "effectId",
      "role",
    ]);
    if (
      Object.keys(member).some((field) => !memberFields.has(field)) ||
      Object.keys(member).length !== memberFields.size
    ) {
      throw new Error("O membro do Team Attack contém campos inválidos");
    }
    const role = member.role;
    if (role !== "main" && role !== "support") {
      throw new Error("O papel do membro do Team Attack é inválido");
    }
    return {
      participantId: requiredText(
        member.participantId,
        "O participante do Team Attack é obrigatório",
      ),
      powerId: requiredText(
        member.powerId,
        "O poder do Team Attack é obrigatório",
      ),
      effectId: requiredText(
        member.effectId,
        "O efeito do Team Attack é obrigatório",
      ),
      role,
    } as const;
  });
  return {
    targetId: requiredText(
      input.targetId,
      "O alvo do Team Attack é obrigatório",
    ),
    members,
  };
}

function assertActionContext(
  current: EncounterDocument,
  userId: string,
  isAdministrator: boolean,
): asserts current is EncounterDocument & { session: SessionState } {
  if (current.status !== "active") {
    throw new EncounterTeamDamageHttpError(409, "O encontro não está ativo");
  }
  if (!current.session) {
    throw new EncounterTeamDamageHttpError(
      409,
      "Este encontro legado não possui estado de combate persistido",
    );
  }
  const actorId = getActiveEncounterParticipantIdForUser(current.state, userId);
  if (!actorId) {
    throw new EncounterTeamDamageHttpError(
      403,
      "Somente o participante do turno atual pode executar o Team Attack",
    );
  }
  if (!canUseOwnLinkedAction(current, userId, isAdministrator)) {
    throw new EncounterTeamDamageHttpError(
      403,
      "Participante fora do encontro",
    );
  }
  const actor = current.state.participants[actorId];
  if (!actor?.characterId) {
    throw new EncounterTeamDamageHttpError(
      409,
      "O participante ativo não possui uma ficha vinculada",
    );
  }
  if (!current.session.participants[actorId]) {
    throw new EncounterTeamDamageHttpError(
      409,
      "O participante ativo não possui estado de sessão",
    );
  }
}

function characterReference(
  db: FirebaseFirestore.Firestore,
  participantId: string,
  participant: EncounterState["participants"][string],
) {
  if (!participant?.characterId) {
    throw new EncounterTeamDamageHttpError(
      409,
      "Um participante do Team Attack não possui uma ficha vinculada",
    );
  }
  return db
    .collection("users")
    .doc(getEncounterParticipantUserId(participant))
    .collection("characters")
    .doc(participant.characterId);
}

function mapCharacterSnapshot(
  snapshot: FirebaseFirestore.DocumentSnapshot,
  ownerId: string,
  characterId: string,
): CharacterDocument {
  if (!snapshot.exists) {
    throw new EncounterTeamDamageHttpError(
      404,
      "Uma das fichas vinculadas ao Team Attack não foi encontrada",
    );
  }
  const character = mapFirestoreToCharacter(snapshot.id, snapshot.data()!);
  if (character.id !== characterId || character.userId !== ownerId) {
    throw new EncounterTeamDamageHttpError(
      409,
      "Uma das fichas vinculadas ao Team Attack é inválida",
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
    const encounterSnapshot = await db
      .collection("encounters")
      .doc(encounterId)
      .get();
    if (!encounterSnapshot.exists) {
      throw new EncounterTeamDamageHttpError(404, "Encontro não encontrado");
    }
    await assertPrivateTableAccess(db, undefined, encounterSnapshot.data(), user, () => new EncounterTeamDamageHttpError(404, "Encontro não encontrado"));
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
      throw new EncounterTeamDamageHttpError(
        403,
        "Participante fora do encontro",
      );

    const participantIds = current.state.initiativeOrder.filter(
      (participantId) => {
        const participant = current.state.participants[participantId];
        return Boolean(
          participant?.characterId &&
          current.session.participants[participantId],
        );
      },
    );
    const snapshots = await Promise.all(
      participantIds.map((participantId) => {
        const participant = current.state.participants[participantId]!;
        return characterReference(db, participantId, participant).get();
      }),
    );
    const characters = Object.fromEntries(
      participantIds.map((participantId, index) => {
        const participant = current.state.participants[participantId]!;
        const character = mapCharacterSnapshot(
          snapshots[index],
          getEncounterParticipantUserId(participant),
          participant.characterId!,
        );
        return [
          participantId,
          projectEncounterPowerOptions(current.state, current.session, participantId, character),
        ] as const;
      }),
    );
    const options = listCharacterTeamDamageOptions(current.state, characters);
    const response: EncounterTeamDamageAttackOptions = {
      actorId,
      ...options,
    };
    return NextResponse.json({ options: response });
  } catch (cause) {
    if (cause instanceof EncounterTeamDamageHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Team Attack Damage options failed", cause);
    return NextResponse.json(
      { message: "Não foi possível consultar o Team Attack com Dano" },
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

  let input: ExecuteEncounterTeamDamageInput;
  try {
    input = parseTeamDamageInput(await request.json());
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
    const rollForAttempt = createRetryStableD20();

    const execution = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const encounterSnapshot = await transaction.get(encounterReference);
      if (!encounterSnapshot.exists) {
        throw new EncounterTeamDamageHttpError(404, "Encontro não encontrado");
      }
      await assertPrivateTableAccess(db, transaction, encounterSnapshot.data(), user, () => new EncounterTeamDamageHttpError(404, "Encontro não encontrado"));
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
        "team-damage",
      );
      assertActionContext(current, user.uid, user.isAdministrator);
      assertEncounterMutationAllowed(current.state);
      const actorId = getActiveEncounterParticipantIdForUser(
        current.state,
        user.uid,
      );
      if (!actorId)
        throw new EncounterTeamDamageHttpError(
          403,
          "Participante fora do encontro",
        );

      const target = current.state.participants[input.targetId];
      if (
        input.targetId === actorId ||
        !target?.characterId ||
        !current.session.participants[input.targetId]
      ) {
        throw new EncounterTeamDamageHttpError(
          400,
          "Alvo do Team Attack inválido",
        );
      }
      const memberIds = new Set<string>();
      for (const member of input.members) {
        if (member.participantId === input.targetId) {
          throw new EncounterTeamDamageHttpError(
            400,
            "O alvo do Team Attack não pode ser um membro",
          );
        }
        if (memberIds.has(member.participantId)) {
          throw new EncounterTeamDamageHttpError(
            400,
            "Os participantes do Team Attack devem ser únicos",
          );
        }
        memberIds.add(member.participantId);
        if (!hasEncounterParticipant(current.state, member.participantId)) {
          throw new EncounterTeamDamageHttpError(
            403,
            "Participante do Team Attack está fora do encontro",
          );
        }
        const participant = current.state.participants[member.participantId];
        if (
          !participant?.characterId ||
          !current.session.participants[member.participantId]
        ) {
          throw new EncounterTeamDamageHttpError(
            409,
            "Participante do Team Attack sem estado de combate",
          );
        }
      }

      if (current.session) current.session = await settleHostedEnhancedTraitSession(db, transaction, current, current.session);
      const targetReference = characterReference(db, input.targetId, target);
      const memberReferences = input.members.map((member) =>
        characterReference(
          db,
          member.participantId,
          current.state.participants[member.participantId],
        ),
      );
      const [targetSnapshot, ...memberSnapshots] = await Promise.all([
        transaction.get(targetReference),
        ...memberReferences.map((reference) => transaction.get(reference)),
      ]);
      const targetCharacter = mapCharacterSnapshot(
        targetSnapshot,
        getEncounterParticipantUserId(target),
        target.characterId,
      );
      const members = input.members.map((member, index) => {
        const participant = current.state.participants[member.participantId]!;
        return {
          ...member,
          character: projectDynamicPowers(
            current.state,
            member.participantId,
            mapCharacterSnapshot(
              memberSnapshots[index],
              getEncounterParticipantUserId(participant),
              participant.characterId!,
            ),
          ),
        };
      });

      let result;
      try {
        result = executeCharacterTeamDamageAttack(
          current.state,
          current.session,
          { targetId: input.targetId, members, targetCharacter },
          rollForAttempt(),
        );
      } catch (cause) {
        throw new EncounterTeamDamageHttpError(
          400,
          cause instanceof Error
            ? cause.message
            : "Team Attack com Dano inválido",
        );
      }

      const objectEffects = reconcileSustainedEncounterEffects(result.encounter, result.session);
      const settled = await settleHostedImmortality(db, transaction, current, objectEffects.encounter, objectEffects.session);
      const updated: EncounterDocument = {
        ...current,
        state: settled.encounter,
        session: settled.session,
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
    if (cause instanceof EncounterTeamDamageHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Team Attack Damage execution failed", cause);
    return NextResponse.json(
      { message: "Não foi possível executar o Team Attack com Dano" },
      { status: 500 },
    );
  }
}
