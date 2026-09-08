import { NextResponse } from "next/server";
import type { DocumentData, Firestore } from "firebase-admin/firestore";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { buildFolderVisibility } from "@/lib/folder-visibility";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import type { CharacterDocument, Folder } from "@/lib/types/character";
import {
  createEncounterDocument,
  getEncounterCharacterLabel,
  resolveEncounterParticipantDrafts,
  type EncounterCharacterOption,
  type EncounterCharacterResolver,
  type EncounterDocument,
} from "@/services/repository/encounter-repo";
import { parseCreateEncounterInput } from "./encounter-api";

export const runtime = "nodejs";

interface VerifiedRequestUser {
  uid: string;
  isAdministrator: boolean;
}

async function verifyRequest(
  request: Request,
): Promise<VerifiedRequestUser | null> {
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

function serializeEncounter(document: EncounterDocument) {
  return {
    ...document,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}

function mapFolder(
  id: string,
  data: DocumentData,
): Folder {
  return {
    id,
    name: typeof data.name === "string" ? data.name : "Pasta",
    createdAt: new Date(0),
    updatedAt: new Date(0),
    parentId:
      typeof data.parentId === "string" && data.parentId.trim() !== ""
        ? data.parentId
        : null,
    adminHidden: data.adminHidden === true,
  };
}

async function loadFolders(db: Firestore, userId: string): Promise<Folder[]> {
  const snapshot = await db
    .collection("users")
    .doc(userId)
    .collection("folders")
    .get();
  return snapshot.docs.map((document) =>
    mapFolder(document.id, document.data()),
  );
}

function canAdministratorUseCharacter(
  actorId: string,
  ownerId: string,
  character: CharacterDocument,
  folders: readonly Folder[],
): boolean {
  if (actorId === ownerId) return true;
  if (character.adminHidden) return false;
  return !buildFolderVisibility([...folders]).isHidden(character.folderId);
}

function createCharacterResolver(
  db: Firestore,
  actorId: string,
): EncounterCharacterResolver {
  const folderCache = new Map<string, Promise<Folder[]>>();
  const foldersFor = (userId: string) => {
    const existing = folderCache.get(userId);
    if (existing) return existing;
    const pending = loadFolders(db, userId);
    folderCache.set(userId, pending);
    return pending;
  };

  return async (userId, characterId) => {
    const snapshot = await db
      .collection("users")
      .doc(userId)
      .collection("characters")
      .doc(characterId)
      .get();
    if (!snapshot.exists) return null;

    const character = mapFirestoreToCharacter(snapshot.id, snapshot.data()!);
    if (character.userId !== userId) return null;
    const folders = await foldersFor(userId);
    return canAdministratorUseCharacter(
      actorId,
      userId,
      character,
      folders,
    )
      ? character
      : null;
  };
}

export async function GET(request: Request) {
  const user = await verifyRequest(request);
  if (!user) {
    return NextResponse.json(
      { message: "Usuário não autenticado" },
      { status: 401 },
    );
  }
  if (!user.isAdministrator) {
    return NextResponse.json(
      { message: "Somente administradores podem consultar fichas do encontro" },
      { status: 403 },
    );
  }

  const userId = new URL(request.url).searchParams.get("userId")?.trim();
  if (!userId) {
    return NextResponse.json(
      { message: "Usuário do participante é obrigatório" },
      { status: 400 },
    );
  }

  try {
    const db = getAdminDb();
    const userReference = db.collection("users").doc(userId);
    const [userSnapshot, charactersSnapshot, folders] = await Promise.all([
      userReference.get(),
      userReference.collection("characters").get(),
      loadFolders(db, userId),
    ]);
    if (!userSnapshot.exists) {
      return NextResponse.json(
        { message: "Usuário do participante não encontrado" },
        { status: 404 },
      );
    }

    const characters: EncounterCharacterOption[] = charactersSnapshot.docs
      .map((document) =>
        mapFirestoreToCharacter(document.id, document.data()),
      )
      .filter(
        (character) =>
          character.userId === userId &&
          canAdministratorUseCharacter(user.uid, userId, character, folders),
      )
      .map((character) => ({
        id: character.id,
        userId,
        label: getEncounterCharacterLabel(character),
      }))
      .sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));

    return NextResponse.json({ characters });
  } catch (cause) {
    console.error("[EncounterAPI] character list failed", cause);
    return NextResponse.json(
      { message: "Não foi possível consultar as fichas do participante" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const user = await verifyRequest(request);
  if (!user) {
    return NextResponse.json(
      { message: "Usuário não autenticado" },
      { status: 401 },
    );
  }
  if (!user.isAdministrator) {
    return NextResponse.json(
      { message: "Somente administradores podem criar encontros" },
      { status: 403 },
    );
  }

  let input;
  try {
    input = parseCreateEncounterInput(await request.json());
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  try {
    const db = getAdminDb();
    const userSnapshots = await Promise.all(
      input.participants.map((participant) =>
        db.collection("users").doc(participant.userId).get(),
      ),
    );
    if (userSnapshots.some((snapshot) => !snapshot.exists)) {
      return NextResponse.json(
        { message: "Todos os participantes devem ser usuários existentes" },
        { status: 400 },
      );
    }

    let participants;
    try {
      participants = await resolveEncounterParticipantDrafts(
        input.participants,
        createCharacterResolver(db, user.uid),
      );
    } catch (cause) {
      return NextResponse.json(
        {
          message:
            cause instanceof Error
              ? cause.message
              : "Não foi possível resolver as fichas do encontro",
        },
        { status: 400 },
      );
    }

    const reference = db.collection("encounters").doc();
    const document = createEncounterDocument(
      { title: input.title, participants },
      reference.id,
      user.uid,
    );
    await reference.create(document);

    return NextResponse.json(
      { encounter: serializeEncounter(document) },
      { status: 201 },
    );
  } catch (cause) {
    console.error("[EncounterAPI] create failed", cause);
    return NextResponse.json(
      { message: "Não foi possível criar o encontro" },
      { status: 500 },
    );
  }
}
