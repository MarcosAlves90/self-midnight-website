import { projectOwnTeamAttackDice, scheduleOwnDice } from "../../actor-attack-dice";
import { prepareCombatAudit } from "../../combat-audit";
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
  hasEncounterParticipant,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  executeCharacterTeamAfflictionAttack,
  listCharacterTeamAfflictionOptions,
} from "@/modules/encounter-session-state";
import type { SessionState } from "@/modules/session-state";
import type {
  EncounterDocument,
  EncounterTeamAfflictionAttackOptions,
  ExecuteEncounterTeamAfflictionInput,
} from "@/services/repository/encounter-repo";

export const runtime = "nodejs";

class EncounterTeamAfflictionHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const fail = (status: number, message: string) => new EncounterTeamAfflictionHttpError(status, message);
const noStore = { headers: { "Cache-Control": "private, no-store" } };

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

function parseTeamAfflictionInput(
  value: unknown,
): ExecuteEncounterTeamAfflictionInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Entrada do Team Attack com Aflição inválida");
  }
  const input = value as Record<string, unknown>;
  const allowedFields = new Set(["targetId", "members"]);
  if (Object.keys(input).some((field) => !allowedFields.has(field))) {
    throw new Error("O Team Attack com Aflição contém campos não permitidos");
  }
  if (Object.keys(input).length !== allowedFields.size) {
    throw new Error("O Team Attack com Aflição exige alvo e membros");
  }
  if (!Array.isArray(input.members)) {
    throw new Error(
      "Os membros do Team Attack com Aflição devem ser uma lista",
    );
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
    throw new EncounterTeamAfflictionHttpError(
      409,
      "O encontro não está ativo",
    );
  }
  if (!current.session) {
    throw new EncounterTeamAfflictionHttpError(
      409,
      "Este encontro legado não possui estado de combate persistido",
    );
  }
  const actorId = getActiveEncounterParticipantIdForUser(current.state, userId);
  if (!actorId) {
    throw new EncounterTeamAfflictionHttpError(
      403,
      "Somente o participante do turno atual pode executar o Team Attack",
    );
  }
  if (!canUseOwnLinkedAction(current, userId, isAdministrator)) {
    throw new EncounterTeamAfflictionHttpError(
      403,
      "Participante fora do encontro",
    );
  }
  const actor = current.state.participants[actorId];
  if (!actor?.characterId) {
    throw new EncounterTeamAfflictionHttpError(
      409,
      "O participante ativo não possui uma ficha vinculada",
    );
  }
  if (!current.session.participants[actorId]) {
    throw new EncounterTeamAfflictionHttpError(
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
    throw new EncounterTeamAfflictionHttpError(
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
    throw new EncounterTeamAfflictionHttpError(
      404,
      "Uma das fichas vinculadas ao Team Attack não foi encontrada",
    );
  }
  const character = mapFirestoreToCharacter(snapshot.id, snapshot.data()!);
  if (character.id !== characterId || character.userId !== ownerId) {
    throw new EncounterTeamAfflictionHttpError(
      409,
      "Uma das fichas vinculadas ao Team Attack é inválida",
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
    const ref = db.collection("encounters").doc(encounterId);
    const gmVersion = readGmTurnVersion(request, fail);
    const loadOptions = async (tx?: FirebaseFirestore.Transaction) => {
      const snap = tx ? await tx.get(ref) : await ref.get();
      if (!snap.exists) throw fail(404, "Encontro não encontrado");
      await assertTableAccess(db, tx, snap.data(), user, () => fail(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(snap.id, snap.data() ?? {});
      const scope = gmVersion !== undefined && tx
        ? await authorizeGmActiveTurnSheet(db, tx, current, user, gmVersion, fail) : undefined;
      if (!scope) assertActionContext(current, user.uid, user.isAdministrator);
      const actorId = scope?.participantId ?? getActiveEncounterParticipantIdForUser(current.state, user.uid);
      if (!actorId || !current.session) throw fail(403, "Participante fora do encontro");
      const session = current.session;
      const rows = await Promise.all(current.state.initiativeOrder.map(async (participantId) => {
        const participant = current.state.participants[participantId];
        if (!participant?.characterId || !session.participants[participantId]) return null;
        const ownerId = getEncounterParticipantUserId(participant);
        const sheet = scope && tx
          ? participantId === scope.participantId ? scope.sheet
            : await readOptionalGmTabletopSheet(db, tx, user.uid, ownerId, participant.characterId)
          : await characterReference(db, participantId, participant).get();
        if (!sheet) return null;
        const character = mapCharacterSnapshot(sheet, ownerId, participant.characterId);
        return [participantId, projectEncounterPowerOptions(current.state, session, participantId, character)] as const;
      }));
      const characters = Object.fromEntries(rows.filter((row) => row !== null));
      const response: EncounterTeamAfflictionAttackOptions = {
        actorId, ...listCharacterTeamAfflictionOptions(current.state, characters),
      };
      return response;
    };
    const options = gmVersion === undefined ? await loadOptions() : await db.runTransaction(loadOptions, { readOnly: true });
    return NextResponse.json({ options }, noStore);
  } catch (cause) {
    if (cause instanceof EncounterTeamAfflictionHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error(
      "[EncounterAPI] Team Attack Affliction options failed",
      cause,
    );
    return NextResponse.json(
      { message: "Não foi possível consultar o Team Attack com Aflição" },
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

  let input: ExecuteEncounterTeamAfflictionInput;
  try {
    input = parseTeamAfflictionInput(await request.json());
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
    const gmVersion = readGmTurnVersion(request, fail);
    let checkRolls: number[] | undefined;

    const execution = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const encounterSnapshot = await transaction.get(encounterReference);
      if (!encounterSnapshot.exists) {
        throw new EncounterTeamAfflictionHttpError(
          404,
          "Encontro não encontrado",
        );
      }
      await assertTableAccess(db, transaction, encounterSnapshot.data(), user, () => new EncounterTeamAfflictionHttpError(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(
        encounterSnapshot.id,
        encounterSnapshot.data() ?? {},
      );
      const audit = await prepareCombatAudit(transaction, encounterReference, current, encounterSnapshot.data() ?? {},
        user, "team-affliction", request, input, (status, message) => new EncounterTeamAfflictionHttpError(status, message));
      await assertAccountsNotUnderErasure(db, [...current.participantUserIds, user.uid], transaction);
      const captureArchive = await prepareEncounterArchiveCapture(
        db,
        transaction,
        current,
        user.uid,
        "team-affliction",
      );
      const scope = gmVersion === undefined ? undefined
        : await authorizeGmActiveTurnSheet(db, transaction, current, user, gmVersion, fail);
      if (!scope) assertActionContext(current, user.uid, user.isAdministrator);
      assertEncounterMutationAllowed(current.state);
      const actorId = scope?.participantId ?? getActiveEncounterParticipantIdForUser(current.state, user.uid);
      if (!actorId || !current.session)
        throw new EncounterTeamAfflictionHttpError(
          403,
          "Participante fora do encontro",
        );

      const target = current.state.participants[input.targetId];
      if (
        input.targetId === actorId ||
        !target?.characterId ||
        !current.session.participants[input.targetId]
      ) {
        throw new EncounterTeamAfflictionHttpError(
          400,
          "Alvo do Team Attack inválido",
        );
      }
      const memberIds = new Set<string>();
      for (const member of input.members) {
        if (member.participantId === input.targetId) {
          throw new EncounterTeamAfflictionHttpError(
            400,
            "O alvo do Team Attack não pode ser um membro",
          );
        }
        if (memberIds.has(member.participantId)) {
          throw new EncounterTeamAfflictionHttpError(
            400,
            "Os participantes do Team Attack devem ser únicos",
          );
        }
        memberIds.add(member.participantId);
        if (!hasEncounterParticipant(current.state, member.participantId)) {
          throw new EncounterTeamAfflictionHttpError(
            403,
            "Participante do Team Attack está fora do encontro",
          );
        }
        const participant = current.state.participants[member.participantId];
        if (
          !participant?.characterId ||
          !current.session.participants[member.participantId]
        ) {
          throw new EncounterTeamAfflictionHttpError(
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
        scope ? readOptionalGmTabletopSheet(db, transaction, user.uid, getEncounterParticipantUserId(target), target.characterId)
          : transaction.get(targetReference),
        ...memberReferences.map((reference, index) => {
          if (!scope) return transaction.get(reference);
          const participantId = input.members[index].participantId;
          if (participantId === scope.participantId) return scope.sheet;
          const participant = current.state.participants[participantId];
          return readOptionalGmTabletopSheet(db, transaction, user.uid, getEncounterParticipantUserId(participant), participant.characterId!);
        }),
      ]);
      if (!targetSnapshot || memberSnapshots.some((snapshot) => !snapshot)) throw fail(403, TABLETOP_GM_SHEET_UNAVAILABLE);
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
              memberSnapshots[index]!,
              getEncounterParticipantUserId(participant),
              participant.characterId!,
            ),
          ),
        };
      });

      checkRolls ??= Array.from({ length: Math.max(3, input.members.length + 1) }, randomD20);
      let result;
      try {
        result = executeCharacterTeamAfflictionAttack(
          current.state,
          current.session,
          {
            targetId: input.targetId,
            conditionInstanceIdPrefix: `encounter:${encounterId}:version:${current.version + 1}:team-affliction:${user.uid}:${input.targetId}`,
            members,
            targetCharacter,
          },
          audit.roll(fixedRoller(checkRolls)),
        );
      } catch (cause) {
        throw new EncounterTeamAfflictionHttpError(
          400,
          cause instanceof Error
            ? cause.message
            : "Team Attack com Aflição inválido",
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
        presentation: updated.tabletop ? projectOwnTeamAttackDice(result.engine.resolution, actorId) : undefined };
    });

    scheduleOwnDice(encounterReference, user, execution.encounter, execution.presentation);
    return NextResponse.json({
      encounter: serializeEncounter(execution.encounter),
      summary: execution.summary,
    });
  } catch (cause) {
    if (cause instanceof InterposePendingError) {
      return NextResponse.json({ message: cause.message }, { status: 409 });
    }
    if (cause instanceof EncounterTeamAfflictionHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error(
      "[EncounterAPI] Team Attack Affliction execution failed",
      cause,
    );
    return NextResponse.json(
      { message: "Não foi possível executar o Team Attack com Aflição" },
      { status: 500 },
    );
  }
}
