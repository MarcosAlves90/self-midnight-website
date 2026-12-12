import { projectOwnAttackDice, scheduleOwnDice } from "../../actor-attack-dice";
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
  type EncounterState,
} from "@/modules/encounter-state";
import {
  executeCharacterNullifySimultaneous,
  listCharacterNullifySimultaneousOptions,
} from "@/modules/encounter-session-state";
import type { SessionState } from "@/modules/session-state";
import type {
  EncounterDocument,
  EncounterNullifySimultaneousOptions,
  ExecuteEncounterNullifySimultaneousInput,
} from "@/services/repository/encounter-repo";

export const runtime = "nodejs";

class EncounterNullifySimultaneousHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const fail = (status: number, message: string) => new EncounterNullifySimultaneousHttpError(status, message);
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

function parseTargetEffectIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("A seleção Precisa exige ao menos um ID de efeito alvo");
  }
  const ids = value.map((item) =>
    requiredText(item, "Cada ID de efeito alvo deve ser um texto não vazio"),
  );
  if (new Set(ids).size !== ids.length) {
    throw new Error("Os IDs de efeito alvo devem ser únicos");
  }
  return ids;
}

function parseNullifySimultaneousInput(
  value: unknown,
): ExecuteEncounterNullifySimultaneousInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Entrada de Nulificar Simultâneo inválida");
  }
  const input = value as Record<string, unknown>;
  // prettier-ignore
  const allowedFields = new Set(["powerId", "effectId", "targetId", "targetEffectIds"]);
  if (Object.keys(input).some((field) => !allowedFields.has(field))) {
    throw new Error(
      "O ataque de Nulificar Simultâneo contém campos não permitidos",
    );
  }
  if (
    Object.keys(input).length < 3 ||
    Object.keys(input).length > allowedFields.size
  ) {
    throw new Error(
      "O ataque de Nulificar Simultâneo exige poder, efeito e alvo",
    );
  }
  const targetEffectIds = Object.prototype.hasOwnProperty.call(
    input,
    "targetEffectIds",
  )
    ? parseTargetEffectIds(input.targetEffectIds)
    : undefined;
  return {
    powerId: requiredText(
      input.powerId,
      "O poder de Nulificar Simultâneo é obrigatório",
    ),
    effectId: requiredText(
      input.effectId,
      "O efeito de Nulificar Simultâneo é obrigatório",
    ),
    targetId: requiredText(
      input.targetId,
      "O alvo de Nulificar Simultâneo é obrigatório",
    ),
    ...(targetEffectIds === undefined ? {} : { targetEffectIds }),
  };
}

function assertActionContext(
  current: EncounterDocument,
  userId: string,
  isAdministrator: boolean,
): asserts current is EncounterDocument & { session: SessionState } {
  if (current.status !== "active") {
    throw new EncounterNullifySimultaneousHttpError(
      409,
      "O encontro não está ativo",
    );
  }
  if (!current.session) {
    throw new EncounterNullifySimultaneousHttpError(
      409,
      "Este encontro legado não possui estado de combate persistido",
    );
  }
  const actorId = getActiveEncounterParticipantIdForUser(current.state, userId);
  if (!actorId) {
    throw new EncounterNullifySimultaneousHttpError(
      403,
      "Somente o participante do turno atual pode executar Nulificar Simultâneo",
    );
  }
  if (!canUseOwnLinkedAction(current, userId, isAdministrator)) {
    throw new EncounterNullifySimultaneousHttpError(
      403,
      "Participante fora do encontro",
    );
  }
  const actor = current.state.participants[actorId];
  if (!actor?.characterId) {
    throw new EncounterNullifySimultaneousHttpError(
      409,
      "O participante ativo não possui uma ficha vinculada",
    );
  }
  if (!current.session.participants[actorId]) {
    throw new EncounterNullifySimultaneousHttpError(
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
    throw new EncounterNullifySimultaneousHttpError(
      404,
      "Ficha vinculada ao encontro não encontrada",
    );
  }
  const character = mapCharacterSnapshot(snapshot.id, snapshot.data()!);
  if (character.id !== characterId || character.userId !== ownerId) {
    throw new EncounterNullifySimultaneousHttpError(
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

function checkRollCount(targetCharacter: CharacterDocument): number {
  const effectCount = targetCharacter.powers.reduce(
    (total, power) => total + power.effects.length,
    0,
  );
  return Math.max(1, 1 + effectCount * 2);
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
      const encounterSnapshot = tx ? await tx.get(ref) : await ref.get();
      if (!encounterSnapshot.exists) throw fail(404, "Encontro não encontrado");
      await assertTableAccess(db, tx, encounterSnapshot.data(), user, () => fail(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(encounterSnapshot.id, encounterSnapshot.data() ?? {});
      const scope = gmVersion !== undefined && tx
        ? await authorizeGmActiveTurnSheet(db, tx, current, user, gmVersion, fail) : undefined;
      if (!scope) assertActionContext(current, user.uid, user.isAdministrator);
      const actorId = scope?.participantId ?? getActiveEncounterParticipantIdForUser(current.state, user.uid);
      if (!actorId || !current.session) throw fail(403, "Participante fora do encontro");
      const session = current.session;
      const actor = current.state.participants[actorId];
      const actorCharacter = projectEncounterPowerOptions(
        current.state,
        session,
        actorId,
        scope ? mapCharacterSnapshot(scope.sheet.id, scope.sheet.data()!)
          : await loadCharacter(db, user.uid, actor.characterId!),
      );
      const targets = await Promise.all(getTargetParticipants({ ...current, session }, actorId).map(async (target) => {
        const participant = current.state.participants[target.participantId];
        const ownerId = getEncounterParticipantUserId(participant);
        const sheet = scope && tx
          ? await readOptionalGmTabletopSheet(db, tx, user.uid, ownerId, participant.characterId!) : undefined;
        if (scope && !sheet) return null;
        const character = sheet ? mapCharacterSnapshot(sheet.id, sheet.data()!)
          : await loadCharacter(db, ownerId, participant.characterId!);
        return { ...target, character: projectEncounterPowerOptions(current.state, session, target.participantId, character) };
      }));
      const derived = listCharacterNullifySimultaneousOptions(actorCharacter, targets.filter((target) => target !== null));
      const options: EncounterNullifySimultaneousOptions = { actorId, attacks: derived.attacks, targets: derived.targets };
      return options;
    };
    const options = gmVersion === undefined ? await loadOptions() : await db.runTransaction(loadOptions, { readOnly: true });
    return NextResponse.json({ options }, noStore);
  } catch (cause) {
    if (cause instanceof EncounterNullifySimultaneousHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Simultaneous Nullify options failed", cause);
    return NextResponse.json(
      {
        message:
          "Não foi possível consultar os ataques de Nulificar Simultâneo",
      },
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

  let input: ExecuteEncounterNullifySimultaneousInput;
  try {
    input = parseNullifySimultaneousInput(await request.json());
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

    const execution = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const encounterSnapshot = await transaction.get(encounterReference);
      if (!encounterSnapshot.exists) {
        throw new EncounterNullifySimultaneousHttpError(
          404,
          "Encontro não encontrado",
        );
      }
      await assertTableAccess(db, transaction, encounterSnapshot.data(), user, () => new EncounterNullifySimultaneousHttpError(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(
        encounterSnapshot.id,
        encounterSnapshot.data() ?? {},
      );
      const audit = await prepareCombatAudit(transaction, encounterReference, current, encounterSnapshot.data() ?? {},
        user, "nullify-simultaneous", request, input, (status, message) => new EncounterNullifySimultaneousHttpError(status, message));
      await assertAccountsNotUnderErasure(db, [...current.participantUserIds, user.uid], transaction);
      const captureArchive = await prepareEncounterArchiveCapture(
        db,
        transaction,
        current,
        user.uid,
        "nullify-simultaneous",
      );
      const scope = gmVersion === undefined ? undefined
        : await authorizeGmActiveTurnSheet(db, transaction, current, user, gmVersion, fail);
      if (!scope) assertActionContext(current, user.uid, user.isAdministrator);
      const ownerId = scope?.ownerId ?? user.uid;
      assertEncounterMutationAllowed(current.state);

      const actorId = scope?.participantId ?? getActiveEncounterParticipantIdForUser(current.state, user.uid);
      if (!actorId || !current.session)
        throw new EncounterNullifySimultaneousHttpError(
          403,
          "Participante fora do encontro",
        );
      const actor = current.state.participants[actorId];
      const participant = current.state.participants[input.targetId];
      if (input.targetId === actorId || !participant?.characterId) {
        throw new EncounterNullifySimultaneousHttpError(
          400,
          "Alvo de Nulificar Simultâneo inválido",
        );
      }
      if (!current.session.participants[input.targetId]) {
        throw new EncounterNullifySimultaneousHttpError(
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
      const targetCharacterReference = db
        .collection("users")
        .doc(getEncounterParticipantUserId(participant))
        .collection("characters")
        .doc(participant.characterId);
      const [actorCharacterSnapshot, targetCharacterSnapshot] =
        await Promise.all([
          scope?.sheet ?? transaction.get(actorCharacterReference),
          scope ? readOptionalGmTabletopSheet(db, transaction, user.uid, getEncounterParticipantUserId(participant), participant.characterId)
            : transaction.get(targetCharacterReference),
        ]);
      if (!targetCharacterSnapshot) throw fail(403, TABLETOP_GM_SHEET_UNAVAILABLE);
      if (!actorCharacterSnapshot.exists || !targetCharacterSnapshot.exists) {
        throw new EncounterNullifySimultaneousHttpError(
          404,
          "Uma das fichas vinculadas a Nulificar Simultâneo não foi encontrada",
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
        targetCharacter.id !== participant.characterId ||
        targetCharacter.userId !== getEncounterParticipantUserId(participant)
      ) {
        throw new EncounterNullifySimultaneousHttpError(
          409,
          "Uma das fichas vinculadas a Nulificar Simultâneo é inválida",
        );
      }

      const checkRolls = Array.from(
        { length: checkRollCount(projectEncounterPowerOptions(
          current.state, current.session, input.targetId, targetCharacter,
        )) },
        randomD20,
      );
      let result;
      try {
        result = executeCharacterNullifySimultaneous(
          current.state,
          current.session,
          {
            actorId,
            targetId: input.targetId,
            powerId: input.powerId,
            effectId: input.effectId,
            actorCharacter,
            targetCharacter,
            targetEffectIds: input.targetEffectIds,
          },
          audit.roll(fixedRoller(checkRolls)),
        );
      } catch (cause) {
        throw new EncounterNullifySimultaneousHttpError(
          400,
          cause instanceof Error
            ? cause.message
            : "Ataque de Nulificar Simultâneo inválido",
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
        presentation: updated.tabletop ? projectOwnAttackDice(result.engine, actorId) : undefined };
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
    if (cause instanceof EncounterNullifySimultaneousHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error(
      "[EncounterAPI] Simultaneous Nullify execution failed",
      cause,
    );
    return NextResponse.json(
      { message: "Não foi possível executar Nulificar Simultâneo" },
      { status: 500 },
    );
  }
}
