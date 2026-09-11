import { NextResponse } from "next/server";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import type { EncounterState } from "@/modules/encounter-state";
import {
  executeCharacterAfflictionAttack,
  executeCharacterAfflictionMultiattack,
  executeCharacterAfflictionSecondary,
  executeCharacterAfflictionSplit,
  listCharacterAfflictionAttackOptions,
  listCharacterAfflictionMultiattackOptions,
  listCharacterAfflictionSecondaryOptions,
  listCharacterAfflictionSplitOptions,
} from "@/modules/encounter-session-state";
import type { SessionState } from "@/modules/session-state";
import type {
  EncounterAfflictionAttackOptions,
  EncounterDocument,
  ExecuteEncounterAfflictionInput,
  ExecuteEncounterAfflictionMultiattackInput,
  ExecuteEncounterAfflictionSecondaryInput,
  ExecuteEncounterAfflictionSplitInput,
} from "@/services/repository/encounter-repo";

export const runtime = "nodejs";

class EncounterAfflictionHttpError extends Error {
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
    return { uid: decoded.uid };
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

function parseAfflictionInput(value: unknown): ExecuteEncounterAfflictionInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Entrada da Aflição inválida");
  }
  const input = value as Record<string, unknown>;
  if (input.mode === "split") {
    const allowedFields = new Set([
      "mode",
      "powerId",
      "effectId",
      "targetIds",
      "targetRanks",
    ]);
    if (Object.keys(input).some((field) => !allowedFields.has(field))) {
      throw new Error("A Aflição Dividida contém campos não permitidos");
    }
    if (Object.keys(input).length !== allowedFields.size) {
      throw new Error(
        "A Aflição Dividida exige modo, poder, efeito, alvos e graduações",
      );
    }
    if (!Array.isArray(input.targetIds) || input.targetIds.length < 2) {
      throw new Error("A Aflição Dividida exige pelo menos dois alvos");
    }
    const targetIds = input.targetIds.map((targetId) =>
      requiredText(targetId, "Os alvos da Aflição Dividida são obrigatórios"),
    );
    if (new Set(targetIds).size !== targetIds.length) {
      throw new Error("A Aflição Dividida não aceita alvos duplicados");
    }
    if (
      !Array.isArray(input.targetRanks) ||
      input.targetRanks.length !== targetIds.length ||
      input.targetRanks.some(
        (rank) =>
          typeof rank !== "number" || !Number.isInteger(rank) || rank < 1,
      )
    ) {
      throw new Error(
        "A Aflição Dividida exige uma graduação positiva para cada alvo",
      );
    }
    const splitInput: ExecuteEncounterAfflictionSplitInput = {
      mode: "split",
      powerId: requiredText(
        input.powerId,
        "O poder da Aflição Dividida é obrigatório",
      ),
      effectId: requiredText(
        input.effectId,
        "O efeito da Aflição Dividida é obrigatório",
      ),
      targetIds,
      targetRanks: input.targetRanks,
    };
    return splitInput;
  }
  if (input.mode === "secondary") {
    const allowedFields = new Set(["mode", "powerId", "effectId", "targetId"]);
    if (Object.keys(input).some((field) => !allowedFields.has(field))) {
      throw new Error(
        "A Aflição com Efeito Secundário contém campos não permitidos",
      );
    }
    if (Object.keys(input).length !== allowedFields.size) {
      throw new Error(
        "A Aflição com Efeito Secundário exige modo, poder, efeito e alvo",
      );
    }
    const secondaryInput: ExecuteEncounterAfflictionSecondaryInput = {
      mode: "secondary",
      powerId: requiredText(
        input.powerId,
        "O poder da Aflição com Efeito Secundário é obrigatório",
      ),
      effectId: requiredText(
        input.effectId,
        "O efeito da Aflição com Efeito Secundário é obrigatório",
      ),
      targetId: requiredText(
        input.targetId,
        "O alvo da Aflição com Efeito Secundário é obrigatório",
      ),
    };
    return secondaryInput;
  }
  if (input.mode === "multiattack") {
    const allowedFields = new Set(["mode", "powerId", "effectId", "targetIds"]);
    if (Object.keys(input).some((field) => !allowedFields.has(field))) {
      throw new Error("A Aflição Multiataque contém campos não permitidos");
    }
    if (Object.keys(input).length !== allowedFields.size) {
      throw new Error(
        "A Aflição Multiataque exige modo, poder, efeito e alvos",
      );
    }
    if (!Array.isArray(input.targetIds) || input.targetIds.length < 2) {
      throw new Error("A Aflição Multiataque exige pelo menos dois alvos");
    }
    const targetIds = input.targetIds.map((targetId) =>
      requiredText(
        targetId,
        "Os alvos da Aflição Multiataque são obrigatórios",
      ),
    );
    if (new Set(targetIds).size !== targetIds.length) {
      throw new Error("A Aflição Multiataque não aceita alvos duplicados");
    }
    const multiattackInput: ExecuteEncounterAfflictionMultiattackInput = {
      mode: "multiattack",
      powerId: requiredText(
        input.powerId,
        "O poder da Aflição Multiataque é obrigatório",
      ),
      effectId: requiredText(
        input.effectId,
        "O efeito da Aflição Multiataque é obrigatório",
      ),
      targetIds,
    };
    return multiattackInput;
  }
  const allowedFields = new Set(["powerId", "effectId", "targetId"]);
  if (Object.keys(input).some((field) => !allowedFields.has(field))) {
    throw new Error("A Aflição contém campos não permitidos");
  }
  if (Object.keys(input).length !== allowedFields.size) {
    throw new Error("A Aflição exige poder, efeito e alvo");
  }
  return {
    powerId: requiredText(input.powerId, "O poder da Aflição é obrigatório"),
    effectId: requiredText(input.effectId, "O efeito da Aflição é obrigatório"),
    targetId: requiredText(input.targetId, "O alvo da Aflição é obrigatório"),
  };
}

function assertActionContext(
  current: EncounterDocument,
  userId: string,
): asserts current is EncounterDocument & { session: SessionState } {
  if (current.status !== "active") {
    throw new EncounterAfflictionHttpError(409, "O encontro não está ativo");
  }
  if (!current.session) {
    throw new EncounterAfflictionHttpError(
      409,
      "Este encontro legado não possui estado de combate persistido",
    );
  }
  if (current.state.activeParticipantId !== userId) {
    throw new EncounterAfflictionHttpError(
      403,
      "Somente o participante do turno atual pode executar a Aflição",
    );
  }
  if (!current.participantUserIds.includes(userId)) {
    throw new EncounterAfflictionHttpError(
      403,
      "Participante fora do encontro",
    );
  }
  const actor = current.state.participants[userId];
  if (!actor?.characterId) {
    throw new EncounterAfflictionHttpError(
      409,
      "O participante ativo não possui uma ficha vinculada",
    );
  }
  if (!current.session.participants[userId]) {
    throw new EncounterAfflictionHttpError(
      409,
      "O participante ativo não possui estado de sessão",
    );
  }
}

function getTargetOptions(
  current: EncounterDocument & { session: SessionState },
  actorId: string,
): EncounterAfflictionAttackOptions["targets"] {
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
      throw new EncounterAfflictionHttpError(404, "Encontro não encontrado");
    }

    const current = mapStoredEncounter(
      encounterSnapshot.id,
      encounterSnapshot.data() ?? {},
    );
    assertActionContext(current, user.uid);
    const actor = current.state.participants[user.uid];
    const characterId = actor.characterId!;
    const characterSnapshot = await db
      .collection("users")
      .doc(user.uid)
      .collection("characters")
      .doc(characterId)
      .get();
    if (!characterSnapshot.exists) {
      throw new EncounterAfflictionHttpError(
        404,
        "Ficha do participante não encontrada",
      );
    }
    const character = mapFirestoreToCharacter(
      characterSnapshot.id,
      characterSnapshot.data()!,
    );
    if (character.id !== characterId || character.userId !== user.uid) {
      throw new EncounterAfflictionHttpError(
        409,
        "A ficha vinculada ao encontro é inválida",
      );
    }

    const options: EncounterAfflictionAttackOptions = {
      actorId: user.uid,
      attacks: listCharacterAfflictionAttackOptions(character),
      secondaries: listCharacterAfflictionSecondaryOptions(character),
      multiattacks: listCharacterAfflictionMultiattackOptions(character),
      splits: listCharacterAfflictionSplitOptions(character),
      targets: getTargetOptions(current, user.uid),
    };
    return NextResponse.json({ options });
  } catch (cause) {
    if (cause instanceof EncounterAfflictionHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Affliction options failed", cause);
    return NextResponse.json(
      { message: "Não foi possível consultar as Aflições" },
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

  let input: ExecuteEncounterAfflictionInput;
  try {
    input = parseAfflictionInput(await request.json());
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

    // Firestore pode repetir a callback da transação. Sorteamos o ataque e a
    // resistência uma única vez para que a contenção não altere o resultado.
    const checkRolls = Array.from(
      {
        length:
          input.mode === "multiattack" || input.mode === "split"
            ? input.targetIds.length * 2
            : 2,
      },
      randomD20,
    );

    const execution = await db.runTransaction(async (transaction) => {
      const encounterSnapshot = await transaction.get(encounterReference);
      if (!encounterSnapshot.exists) {
        throw new EncounterAfflictionHttpError(404, "Encontro não encontrado");
      }
      const current = mapStoredEncounter(
        encounterSnapshot.id,
        encounterSnapshot.data() ?? {},
      );
      assertActionContext(current, user.uid);

      const actor = current.state.participants[user.uid];
      const targetIds =
        input.mode === "multiattack" || input.mode === "split"
          ? input.targetIds
          : [input.targetId];
      if (
        targetIds.length <
          (input.mode === "multiattack" || input.mode === "split" ? 2 : 1) ||
        new Set(targetIds).size !== targetIds.length
      ) {
        throw new EncounterAfflictionHttpError(
          400,
          "Alvos da Aflição inválidos",
        );
      }
      const targetParticipants = targetIds.map((targetId) => {
        const target = current.state.participants[targetId];
        if (targetId === user.uid || !target?.characterId) {
          throw new EncounterAfflictionHttpError(
            400,
            "Alvo da Aflição inválido",
          );
        }
        if (!current.session.participants[targetId]) {
          throw new EncounterAfflictionHttpError(
            409,
            "Um alvo não possui estado de sessão",
          );
        }
        return target;
      });

      const actorCharacterReference = db
        .collection("users")
        .doc(user.uid)
        .collection("characters")
        .doc(actor.characterId!);
      const [actorCharacterSnapshot, ...targetCharacterSnapshots] =
        await Promise.all([
          transaction.get(actorCharacterReference),
          ...targetParticipants.map((target, index) =>
            transaction.get(
              db
                .collection("users")
                .doc(targetIds[index])
                .collection("characters")
                .doc(target.characterId!),
            ),
          ),
        ]);
      if (
        !actorCharacterSnapshot.exists ||
        targetCharacterSnapshots.some((snapshot) => !snapshot.exists)
      ) {
        throw new EncounterAfflictionHttpError(
          404,
          "Uma das fichas vinculadas à Aflição não foi encontrada",
        );
      }

      const actorCharacter = mapFirestoreToCharacter(
        actorCharacterSnapshot.id,
        actorCharacterSnapshot.data()!,
      );
      const targetCharacters = targetCharacterSnapshots.map((snapshot, index) =>
        mapFirestoreToCharacter(snapshot.id, snapshot.data()!),
      );
      if (
        actorCharacter.id !== actor.characterId ||
        actorCharacter.userId !== user.uid
      ) {
        throw new EncounterAfflictionHttpError(
          409,
          "A ficha do participante ativo vinculada à Aflição é inválida",
        );
      }
      for (const [index, targetCharacter] of targetCharacters.entries()) {
        const target = targetParticipants[index];
        if (
          targetCharacter.id !== target.characterId ||
          targetCharacter.userId !== targetIds[index]
        ) {
          throw new EncounterAfflictionHttpError(
            409,
            "Uma das fichas vinculadas à Aflição é inválida",
          );
        }
      }

      let result:
        | ReturnType<typeof executeCharacterAfflictionAttack>
        | ReturnType<typeof executeCharacterAfflictionMultiattack>
        | ReturnType<typeof executeCharacterAfflictionSecondary>
        | ReturnType<typeof executeCharacterAfflictionSplit>;
      try {
        if (input.mode === "secondary") {
          result = executeCharacterAfflictionSecondary(
            current.state,
            current.session,
            {
              actorId: user.uid,
              targetId: targetIds[0],
              powerId: input.powerId,
              effectId: input.effectId,
              conditionInstanceIdPrefix: `encounter:${encounterId}:version:${current.version + 1}:secondary-affliction:${user.uid}:${targetIds[0]}`,
              actorCharacter,
              targetCharacter: targetCharacters[0],
            },
            fixedRoller(checkRolls),
          );
        } else if (input.mode === "split") {
          result = executeCharacterAfflictionSplit(
            current.state,
            current.session,
            {
              actorId: user.uid,
              targetIds,
              targetRanks: input.targetRanks,
              powerId: input.powerId,
              effectId: input.effectId,
              conditionInstanceIdPrefix: `encounter:${encounterId}:version:${current.version + 1}:split-affliction:${user.uid}`,
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacters.map((character, index) => [
                  targetIds[index],
                  character,
                ]),
              ),
            },
            fixedRoller(checkRolls),
          );
        } else if (input.mode === "multiattack") {
          result = executeCharacterAfflictionMultiattack(
            current.state,
            current.session,
            {
              actorId: user.uid,
              targetIds,
              powerId: input.powerId,
              effectId: input.effectId,
              conditionInstanceIdPrefix: `encounter:${encounterId}:version:${current.version + 1}:multiattack-affliction:${user.uid}`,
              actorCharacter,
              targetCharacters: Object.fromEntries(
                targetCharacters.map((character, index) => [
                  targetIds[index],
                  character,
                ]),
              ),
            },
            fixedRoller(checkRolls),
          );
        } else {
          result = executeCharacterAfflictionAttack(
            current.state,
            current.session,
            {
              actorId: user.uid,
              targetId: targetIds[0],
              powerId: input.powerId,
              effectId: input.effectId,
              conditionInstanceIdPrefix: `encounter:${encounterId}:version:${current.version + 1}:affliction:${user.uid}:${targetIds[0]}`,
              actorCharacter,
              targetCharacter: targetCharacters[0],
            },
            fixedRoller(checkRolls),
          );
        }
      } catch (cause) {
        throw new EncounterAfflictionHttpError(
          400,
          cause instanceof Error ? cause.message : "Aflição inválida",
        );
      }

      const updated: EncounterDocument = {
        ...current,
        state: result.encounter,
        session: result.session,
        version: current.version + 1,
        updatedAt: new Date(),
      };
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
    if (cause instanceof EncounterAfflictionHttpError) {
      return NextResponse.json(
        { message: cause.message },
        { status: cause.status },
      );
    }
    console.error("[EncounterAPI] Affliction execution failed", cause);
    return NextResponse.json(
      { message: "Não foi possível executar a Aflição" },
      { status: 500 },
    );
  }
}
