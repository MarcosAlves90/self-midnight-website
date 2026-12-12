import { projectOwnAttackDice, scheduleOwnDice } from "../../actor-attack-dice";
import { prepareCombatAudit } from "../../combat-audit";
import type { Transaction } from "firebase-admin/firestore";
import { authorizeGmActiveTurnSheet, readGmTurnVersion } from "@/lib/tabletop-gm-active-sheet";
import { assertTableAccess } from "../../private-table-access";
import { settleHostedEnhancedTraitSession } from "../../hosted-enhanced-traits";
import { withDirectPowerTargets } from "@/modules/encounter-session-state/application/spatial-target-eligibility";
import { getAttackTradeoffCaps, readAttackTradeoffSubmission } from "@/modules/advantages/domain/attack-tradeoff";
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
import { hasPowerAttackAdvantage } from "@/modules/advantages";
import {
  getActiveEncounterParticipantIdForUser,
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  executeCharacterWeakenAttack,
  executeCharacterWeakenMultiattack,
  executeCharacterWeakenSplit,
  listCharacterWeakenAttackOptions,
  listCharacterWeakenMultiattackOptions,
  listCharacterWeakenSplitOptions,
} from "@/modules/encounter-session-state";
import type { SessionState } from "@/modules/session-state";
import type {
  EncounterDocument,
  EncounterWeakenAttackOptions,
  ExecuteEncounterWeakenInput,
  ExecuteEncounterWeakenMultiattackInput,
  ExecuteEncounterWeakenSplitInput,
} from "@/services/repository/encounter-repo";

export const runtime = "nodejs";

class EncounterWeakenHttpError extends Error {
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

function parseWeakenInput(value: unknown): ExecuteEncounterWeakenInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Entrada do ataque de Enfraquecer inválida");
  }
  const input = value as Record<string, unknown>;
  if (input.mode === "split") {
    const allowedFields = new Set([
      "mode",
      "powerId",
      "effectId",
      "targetIds",
      "targetRanks",
      "powerAttackPenalty",
    ]);
    const requiredFields = [
      "mode",
      "powerId",
      "effectId",
      "targetIds",
      "targetRanks",
    ];
    if (Object.keys(input).some((field) => !allowedFields.has(field))) {
      throw new Error("O Enfraquecer Dividido contém campos não permitidos");
    }
    if (
      requiredFields.some(
        (field) => !Object.prototype.hasOwnProperty.call(input, field),
      )
    ) {
      throw new Error(
        "O Enfraquecer Dividido exige modo, poder, efeito, alvos e graduações",
      );
    }
    if (
      input.powerAttackPenalty !== undefined &&
      (!Number.isInteger(input.powerAttackPenalty) ||
        (input.powerAttackPenalty as number) < 0 ||
        (input.powerAttackPenalty as number) > 5)
    ) {
      throw new Error(
        "A penalidade de Ataque Poderoso deve ser um inteiro entre 0 e 5",
      );
    }
    if (!Array.isArray(input.targetIds) || input.targetIds.length < 2) {
      throw new Error("O Enfraquecer Dividido exige pelo menos dois alvos");
    }
    if (
      !Array.isArray(input.targetRanks) ||
      input.targetRanks.length !== input.targetIds.length ||
      input.targetRanks.some(
        (rank) => !Number.isInteger(rank) || (rank as number) < 1,
      )
    ) {
      throw new Error(
        "As graduações do Enfraquecer Dividido devem ser positivas e corresponder aos alvos",
      );
    }
    const targetIds = input.targetIds.map((targetId) =>
      requiredText(
        targetId,
        "Os alvos do Enfraquecer Dividido são obrigatórios",
      ),
    );
    if (new Set(targetIds).size !== targetIds.length) {
      throw new Error("O Enfraquecer Dividido não aceita alvos duplicados");
    }
    const splitInput: ExecuteEncounterWeakenSplitInput = {
      mode: "split",
      powerId: requiredText(
        input.powerId,
        "O poder do Enfraquecer Dividido é obrigatório",
      ),
      effectId: requiredText(
        input.effectId,
        "O efeito do Enfraquecer Dividido é obrigatório",
      ),
      targetIds,
      targetRanks: input.targetRanks as number[],
      ...(input.powerAttackPenalty === undefined
        ? {}
        : { powerAttackPenalty: input.powerAttackPenalty as number }),
    };
    return splitInput;
  }
  if (input.mode === "multiattack") {
    const allowedFields = new Set([
      "mode",
      "powerId",
      "effectId",
      "targetIds",
      "powerAttackPenalty",
    ]);
    const requiredFields = ["mode", "powerId", "effectId", "targetIds"];
    if (Object.keys(input).some((field) => !allowedFields.has(field))) {
      throw new Error("O Enfraquecer Multiataque contém campos não permitidos");
    }
    if (
      requiredFields.some(
        (field) => !Object.prototype.hasOwnProperty.call(input, field),
      )
    ) {
      throw new Error(
        "O Enfraquecer Multiataque exige modo, poder, efeito e alvos",
      );
    }
    if (
      input.powerAttackPenalty !== undefined &&
      (!Number.isInteger(input.powerAttackPenalty) ||
        (input.powerAttackPenalty as number) < 0 ||
        (input.powerAttackPenalty as number) > 5)
    ) {
      throw new Error(
        "A penalidade de Ataque Poderoso deve ser um inteiro entre 0 e 5",
      );
    }
    if (!Array.isArray(input.targetIds) || input.targetIds.length < 2) {
      throw new Error("O Enfraquecer Multiataque exige pelo menos dois alvos");
    }
    const targetIds = input.targetIds.map((targetId) =>
      requiredText(
        targetId,
        "Os alvos do Enfraquecer Multiataque são obrigatórios",
      ),
    );
    if (new Set(targetIds).size !== targetIds.length) {
      throw new Error("O Enfraquecer Multiataque não aceita alvos duplicados");
    }
    const multiattackInput: ExecuteEncounterWeakenMultiattackInput = {
      mode: "multiattack",
      powerId: requiredText(
        input.powerId,
        "O poder do Enfraquecer Multiataque é obrigatório",
      ),
      effectId: requiredText(
        input.effectId,
        "O efeito do Enfraquecer Multiataque é obrigatório",
      ),
      targetIds,
      ...(input.powerAttackPenalty === undefined
        ? {}
        : { powerAttackPenalty: input.powerAttackPenalty as number }),
    };
    return multiattackInput;
  }
  const allowedFields = new Set([
    "powerId",
    "effectId",
    "targetId",
    "powerAttackPenalty",
    "attackTradeoff",
    "attackTradeoffVersion",
    "minionRoutineVersion",
    "expectedVersion",
  ]);
  if (Object.keys(input).some((field) => !allowedFields.has(field))) {
    throw new Error("O ataque de Enfraquecer contém campos não permitidos");
  }
  if (["powerId", "effectId", "targetId"].some((field) => !Object.prototype.hasOwnProperty.call(input, field))) {
    throw new Error("O ataque de Enfraquecer exige poder, efeito e alvo");
  }
  if (
    input.powerAttackPenalty !== undefined &&
    (!Number.isInteger(input.powerAttackPenalty) ||
      (input.powerAttackPenalty as number) < 0 ||
      (input.powerAttackPenalty as number) > 5)
  ) {
    throw new Error(
      "A penalidade de Ataque Poderoso deve ser um inteiro entre 0 e 5",
    );
  }
  const version = input.expectedVersion;
  if (version !== undefined && (typeof version !== "number" || !Number.isSafeInteger(version) || version < 1)) {
    throw new Error("Versão da mesa inválida.");
  }
  const routineVersion = input.minionRoutineVersion;
  if (routineVersion !== undefined && (typeof routineVersion !== "number" ||
      !Number.isSafeInteger(routineVersion) || routineVersion < 1 ||
      input.attackTradeoff !== undefined || Number(input.powerAttackPenalty ?? 0) > 0))
    throw new Error("A solicitação de ataque de rotina é inválida.");
  return {
    ...readAttackTradeoffSubmission(input),
    ...(version === undefined ? {} : { expectedVersion: version }),
    ...(routineVersion === undefined ? {} : { minionRoutineVersion: routineVersion }),
    powerId: requiredText(input.powerId, "O poder do ataque é obrigatório"),
    effectId: requiredText(input.effectId, "O efeito do ataque é obrigatório"),
    targetId: requiredText(input.targetId, "O alvo do ataque é obrigatório"),
    ...(input.powerAttackPenalty === undefined
      ? {}
      : { powerAttackPenalty: input.powerAttackPenalty as number }),
  };
}

function assertSession(current: EncounterDocument): asserts current is EncounterDocument & { session: SessionState } {
  if (!current.session) throw new EncounterWeakenHttpError(409, "Este encontro legado não possui estado de combate persistido");
}

function assertActionContext(
  current: EncounterDocument,
  userId: string,
  isAdministrator: boolean,
): asserts current is EncounterDocument & { session: SessionState } {
  if (current.status !== "active") {
    throw new EncounterWeakenHttpError(409, "O encontro não está ativo");
  }
  if (!current.session) {
    throw new EncounterWeakenHttpError(
      409,
      "Este encontro legado não possui estado de combate persistido",
    );
  }
  const actorId = getActiveEncounterParticipantIdForUser(current.state, userId);
  if (!actorId) {
    throw new EncounterWeakenHttpError(
      403,
      "Somente o participante do turno atual pode executar o ataque",
    );
  }
  if (!canUseOwnLinkedAction(current, userId, isAdministrator)) {
    throw new EncounterWeakenHttpError(403, "Participante fora do encontro");
  }
  const actor = current.state.participants[actorId];
  if (!actor?.characterId) {
    throw new EncounterWeakenHttpError(
      409,
      "O participante ativo não possui uma ficha vinculada",
    );
  }
  if (!current.session.participants[actorId]) {
    throw new EncounterWeakenHttpError(
      409,
      "O participante ativo não possui estado de sessão",
    );
  }
}

function getTargetOptions(
  current: EncounterDocument & { session: SessionState },
  actorId: string,
): EncounterWeakenAttackOptions["targets"] {
  return current.state.initiativeOrder.flatMap((participantId) => {
    if (participantId === actorId) return [];
    const participant = current.state.participants[participantId];
    if (!participant?.characterId) return [];
    if (!current.session.participants[participantId]) return [];
    return [{ participantId, label: participant.label }];
  });
}

function randomD20(): number {
  return Math.floor(Math.random() * 20) + 1;
}

function cachedSequenceRoller(values: number[], maximumRolls: number) {
  let index = 0;
  return () => {
    if (index >= maximumRolls) {
      throw new Error(
        "A resolução consumiu mais rolagens do que o fluxo suporta",
      );
    }
    const value = values[index] ?? randomD20();
    values[index] = value;
    index += 1;
    return value;
  };
}

function cachedDirectRoller(values: number[]) {
  let index = 0;
  return () => {
    const value = values[index] ?? randomD20();
    values[index] = value;
    index += 1;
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
    const failure = (status: number, message: string) => new EncounterWeakenHttpError(status, message);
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
      const character = await db.collection("users").doc(user.uid).collection("characters").doc(characterId).get();
      if (!character.exists) throw failure(404, "Ficha do participante não encontrada");
      const sheet = mapFirestoreToCharacter(character.id, character.data()!);
      if (sheet.id !== characterId || sheet.userId !== user.uid) throw failure(409, "A ficha vinculada ao encontro é inválida");
      return { current, actorId, sheet };
    };
    const { current, actorId, sheet } = gmTurnVersion === undefined ? await readSource()
      : await db.runTransaction(readSource, { readOnly: true });
    const character = projectEncounterPowerOptions(current.state, current.session, actorId, sheet);

    const targets = getTargetOptions(current, actorId);
    const options: EncounterWeakenAttackOptions = {
      actorId,
      attacks: withDirectPowerTargets(
        listCharacterWeakenAttackOptions(character), targets, current.state, current.session, actorId, character,
      ),
      multiattacks: listCharacterWeakenMultiattackOptions(character),
      splits: listCharacterWeakenSplitOptions(character),
      targets,
      attackTradeoffCaps: getAttackTradeoffCaps(character.advantages),
      maxPowerAttackPenalty: hasPowerAttackAdvantage(character.advantages)
        ? 5
        : 2,
      activePowerAttackPenalty:
        current.state.participants[actorId]?.powerAttackManeuver?.penalty,
    };
    return NextResponse.json({ options }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) {
    if (cause instanceof EncounterWeakenHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Weaken options failed", cause);
    return NextResponse.json(
      { message: "Não foi possível consultar os ataques de Enfraquecer" },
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

  let input: ExecuteEncounterWeakenInput;
  try {
    input = parseWeakenInput(await request.json());
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const failure = (status: number, message: string) => new EncounterWeakenHttpError(status, message);
    const gmTurnVersion = readGmTurnVersion(request, failure);
    const encounterReference = db.collection("encounters").doc(encounterId);

    // Preserve resolved d20s across retries, but draw only when a validated
    // resolver asks for one.
    const checkRolls: number[] = [];

    const execution = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      const encounterSnapshot = await transaction.get(encounterReference);
      if (!encounterSnapshot.exists) {
        throw new EncounterWeakenHttpError(404, "Encontro não encontrado");
      }
      await assertTableAccess(db, transaction, encounterSnapshot.data(), user, () => new EncounterWeakenHttpError(404, "Encontro não encontrado"));
      const current = mapStoredEncounter(
        encounterSnapshot.id,
        encounterSnapshot.data() ?? {},
      );
      const audit = await prepareCombatAudit(transaction, encounterReference, current, encounterSnapshot.data() ?? {},
        user, "weaken", request, input, (status, message) => new EncounterWeakenHttpError(status, message));
      await assertAccountsNotUnderErasure(db, [...current.participantUserIds, user.uid], transaction);
      const captureArchive = await prepareEncounterArchiveCapture(
        db,
        transaction,
        current,
        user.uid,
        "weaken",
      );
      const scope = gmTurnVersion === undefined ? undefined
        : await authorizeGmActiveTurnSheet(db, transaction, current, user, gmTurnVersion, failure);
      if (!scope) assertActionContext(current, user.uid, user.isAdministrator);
      assertSession(current);
      const ownerId = scope?.ownerId ?? user.uid;
      if ("expectedVersion" in input && input.expectedVersion !== undefined && input.expectedVersion !== current.version) {
        throw new EncounterWeakenHttpError(409, "A mesa mudou. Abra o menu do alvo de novo.");
      }
      assertEncounterMutationAllowed(current.state);

      const actorId = scope?.participantId ?? getActiveEncounterParticipantIdForUser(
        current.state,
        user.uid,
      );
      if (!actorId)
        throw new EncounterWeakenHttpError(
          403,
          "Participante fora do encontro",
        );
      if ("attackTradeoffVersion" in input && input.attackTradeoffVersion !== undefined && input.attackTradeoffVersion !== current.version)
      throw new EncounterWeakenHttpError(409, "O encontro mudou. Confirme a manobra novamente.");
      if ("minionRoutineVersion" in input && input.minionRoutineVersion !== undefined && input.minionRoutineVersion !== current.version)
      throw new EncounterWeakenHttpError(409, "O encontro mudou. Confirme o ataque de rotina novamente.");
      if (current.session) current.session = await settleHostedEnhancedTraitSession(db, transaction, current, current.session);
      const actor = current.state.participants[actorId];
      const targetIds =
        input.mode === "multiattack" || input.mode === "split"
          ? input.targetIds
          : [input.targetId];
      if (
        targetIds.length <
          (input.mode === "multiattack" || input.mode === "split" ? 2 : 1) ||
        new Set(targetIds).size !== targetIds.length
      ) {
        throw new EncounterWeakenHttpError(400, "Alvos do ataque inválidos");
      }
      const targetParticipants = targetIds.map((targetId) => {
        const target = current.state.participants[targetId];
        if (targetId === actorId || !target?.characterId) {
          throw new EncounterWeakenHttpError(400, "Alvo do ataque inválido");
        }
        if (!current.session.participants[targetId]) {
          throw new EncounterWeakenHttpError(
            409,
            "Um alvo não possui estado de sessão",
          );
        }
        return target;
      });

      const actorCharacterReference = db
        .collection("users")
        .doc(ownerId)
        .collection("characters")
        .doc(actor.characterId!);
      const [actorCharacterSnapshot, ...targetCharacterSnapshots] =
        await Promise.all([
          transaction.get(actorCharacterReference),
          ...targetParticipants.map((target, index) =>
            transaction.get(
              db
                .collection("users")
                .doc(getEncounterParticipantUserId(target))
                .collection("characters")
                .doc(target.characterId!),
            ),
          ),
        ]);
      if (
        !actorCharacterSnapshot.exists ||
        targetCharacterSnapshots.some((snapshot) => !snapshot.exists)
      ) {
        throw new EncounterWeakenHttpError(
          404,
          "Uma das fichas vinculadas ao Enfraquecer não foi encontrada",
        );
      }

      const actorCharacter = projectDynamicPowers(
        current.state,
        actorId,
        mapFirestoreToCharacter(
          actorCharacterSnapshot.id,
          actorCharacterSnapshot.data()!,
        ),
      );
      if (
        actorCharacter.id !== actor.characterId ||
        actorCharacter.userId !== ownerId
      ) {
        throw new EncounterWeakenHttpError(
          409,
          "A ficha do participante ativo vinculada ao Enfraquecer é inválida",
        );
      }
      const targetCharacters = targetCharacterSnapshots.map((snapshot, index) =>
        mapFirestoreToCharacter(snapshot.id, snapshot.data()!),
      );
      for (const [index, targetCharacter] of targetCharacters.entries()) {
        const target = targetParticipants[index];
        if (
          targetCharacter.id !== target.characterId ||
          targetCharacter.userId !== getEncounterParticipantUserId(target)
        ) {
          throw new EncounterWeakenHttpError(
            409,
            "Uma das fichas vinculadas ao Enfraquecer é inválida",
          );
        }
      }

      const rollD20 =
        input.mode === "multiattack" || input.mode === "split"
          ? audit.roll(cachedSequenceRoller(checkRolls, targetIds.length * 2))
          : audit.roll(cachedDirectRoller(checkRolls));
      let result;
      try {
        if (input.mode === "multiattack") {
          result = executeCharacterWeakenMultiattack(
            current.state,
            current.session,
            {
              actorId,
              maintenanceOccurrenceId: `version:${current.version + 1}`,
              targetIds,
              powerId: input.powerId,
              effectId: input.effectId,
              powerAttackPenalty: input.powerAttackPenalty,
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacters.map((character, index) => [
                  targetIds[index],
                  character,
                ]),
              ),
            },
            rollD20,
          );
        } else if (input.mode === "split") {
          result = executeCharacterWeakenSplit(
            current.state,
            current.session,
            {
              actorId,
              maintenanceOccurrenceId: `version:${current.version + 1}`,
              targetIds,
              targetRanks: input.targetRanks,
              powerId: input.powerId,
              effectId: input.effectId,
              powerAttackPenalty: input.powerAttackPenalty,
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacters.map((character, index) => [
                  targetIds[index],
                  character,
                ]),
              ),
            },
            rollD20,
          );
        } else {
          const stance = readAttackTradeoffSubmission({
            attackTradeoff: "attackTradeoff" in input ? input.attackTradeoff : undefined,
            attackTradeoffVersion: "attackTradeoffVersion" in input ? input.attackTradeoffVersion : undefined,
          });
          result = executeCharacterWeakenAttack(
            current.state,
            current.session,
            {
              actorId,
              targetId: targetIds[0],
              powerId: input.powerId,
              effectId: input.effectId,
              attackTradeoff: stance.attackTradeoff,
              powerAttackPenalty: input.powerAttackPenalty,
              ...(input.minionRoutineVersion !== undefined ? { minionRoutine: true as const } : {}),
              actorCharacter,
              targetCharacter: targetCharacters[0],
            },
            rollD20,
          );
        }
      } catch (cause) {
        if (cause instanceof EncounterWeakenHttpError) throw cause;
        throw new EncounterWeakenHttpError(
          400,
          cause instanceof Error
            ? cause.message
            : "Ataque de Enfraquecer inválido",
        );
      }

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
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
        presentation: updated.tabletop ? (projectOwnAttackDice("use" in result.engine ? result.engine.use : result.engine, actorId)) : undefined };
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
    if (cause instanceof EncounterWeakenHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Weaken execution failed", cause);
    return NextResponse.json(
      { message: "Não foi possível executar o ataque de Enfraquecer" },
      { status: 500 },
    );
  }
}
