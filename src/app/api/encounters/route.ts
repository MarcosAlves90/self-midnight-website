import { assertCurrentStructuredVehicleFunding } from "@/modules/vehicle-sharing/domain/structured-vehicle-funding";
import { recordTabletopCreation } from "./tabletop-audit-journal";
import { privateTableAccountRole } from "@/lib/private-table-account-lifecycle";
import { assertEligibleTabletopAccount } from "@/lib/tabletop-account-access";
import { TabletopError } from "@/services/repository/tabletop-roster";
import { assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { NextResponse } from "next/server";
import type { DocumentData, Firestore } from "firebase-admin/firestore";
import { getAdminDb, verifyIdToken } from "@/lib/firebaseAdmin";
import { buildFolderVisibility } from "@/lib/folder-visibility";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import type { CharacterDocument, Folder } from "@/lib/types/character";
import {
  canUseCampaignNpcSheet,
  getCampaignNpcOptions,
} from "@/modules/campaigns/domain/campaign-npcs";
import { getAlternateVehicleGroup } from "@/modules/character-assets";
import {
  createEncounterDocument,
  getEncounterCharacterLabel,
  getEncounterVehicleOptions,
  resolveEncounterParticipantDrafts,
  type EncounterCharacterOption,
  type EncounterCampaignVehicleSnapshot,
  type EncounterVehicleOption,
  type EncounterCampaignVehicleResolver,
  type EncounterCharacterResolver,
} from "@/services/repository/encounter-repo";
import {
  campaignFromDocument,
  vehicleFromDocument,
} from "../campaigns/campaign-api";
import { parseCreateTabletopInput } from "./encounter-api";
import { serializeEncounter } from "./encounter-document";

export const runtime = "nodejs";

interface VerifiedRequestUser {
  uid: string;
  isAdministrator: boolean;
}

interface ObservedCampaignVehicleVersion {
  campaignId: string;
  campaignVersion: number;
  registryAssetId: string;
  vehicleVersion: number;
  ownerUserId: string;
  ownerCharacterId: string;
  ownerVersion: number;
}

class EncounterCampaignAccessError extends Error {}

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

function mapFolder(id: string, data: DocumentData): Folder {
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
  observedCharacterVersions?: Map<string, number>,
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

    const data = snapshot.data()!;
    observedCharacterVersions?.set(
      `${userId}/${characterId}`,
      Number(data.version ?? 0),
    );
    const character = mapFirestoreToCharacter(snapshot.id, data);
    if (character.userId !== userId) return null;
    const folders = await foldersFor(userId);
    return canAdministratorUseCharacter(actorId, userId, character, folders)
      ? character
      : null;
  };
}

async function campaignVehicleOptionsForUser(
  db: Firestore,
  encounterAdministratorId: string,
  participantUserId: string,
): Promise<Map<string, EncounterVehicleOption[]>> {
  const result = new Map<string, EncounterVehicleOption[]>();
  const memberships = await db
    .collection("campaigns")
    .where("memberUserIds", "array-contains", participantUserId)
    .get();

  for (const campaignSnapshot of memberships.docs) {
    const campaign = campaignFromDocument(
      campaignSnapshot.id,
      campaignSnapshot.data(),
    );
    if (
      !campaign.members.some(
        (member) => member.userId === encounterAdministratorId,
      )
    ) {
      continue;
    }
    const operatorMember = campaign.members.find(
      (member) => member.userId === participantUserId,
    );
    if (!operatorMember?.characterIds.length) continue;

    const registrations = await db
      .collection("vehicleRegistry")
      .where("campaignId", "==", campaign.id)
      .get();
    for (const registration of registrations.docs) {
      const record = vehicleFromDocument(registration.data());
      if (
        record.campaignId !== campaign.id ||
        !campaign.vehicleAssetIds.includes(record.assetId) ||
        (record.custody.kind === "member" &&
          record.custody.userId !== participantUserId)
      ) {
        continue;
      }
      const ownerSnapshot = await db
        .collection("users")
        .doc(record.owner.userId)
        .collection("characters")
        .doc(record.owner.characterId)
        .get();
      if (!ownerSnapshot.exists) continue;
      const owner = mapFirestoreToCharacter(
        ownerSnapshot.id,
        ownerSnapshot.data()!,
      );
      if (owner.userId !== record.owner.userId) continue;
      const group = getAlternateVehicleGroup(
        owner.assets ?? [],
        record.assetId,
      );
      const selectedAsset = (owner.assets ?? []).find(
        (asset) => asset.id === record.assetId,
      );
      if (
        !selectedAsset ||
        (!group &&
          (selectedAsset.alternateVehicle !== undefined ||
            (owner.assets ?? []).some(
              (asset) =>
                asset.alternateVehicle?.baseVehicleAssetId === selectedAsset.id,
            )))
      ) {
        continue;
      }
      const groupAssets = group?.vehicles ?? [selectedAsset];
      const groupIds = groupAssets.map((asset) => asset.id).sort();
      if (
        groupIds.length !== record.groupAssetIds.length ||
        groupIds.some(
          (id, index) => id !== [...record.groupAssetIds].sort()[index],
        )
      ) {
        continue;
      }
      try { assertCurrentStructuredVehicleFunding(owner.assets ?? [], record); }
      catch { continue; }
      const personalOptions = getEncounterVehicleOptions(owner, { campaignFunded: true }).filter(
        (vehicle) => record.groupAssetIds.includes(vehicle.id),
      );
      const ownerName = getEncounterCharacterLabel(owner);
      const custodyLabel =
        record.custody.kind === "member"
          ? `${record.custody.userId} · ficha ${record.custody.characterId}`
          : "armazenado pela campanha";
      for (const characterId of operatorMember.characterIds) {
        if (
          record.custody.kind === "member" &&
          (record.custody.userId !== participantUserId ||
            record.custody.characterId !== characterId)
        ) {
          continue;
        }
        const options = result.get(characterId) ?? [];
        options.push(
          ...personalOptions.map((vehicle) => ({
            ...vehicle,
            label: `${vehicle.label} · ${campaign.name} · proprietário ${ownerName} · custódia ${custodyLabel}`,
            campaignId: campaign.id,
          })),
        );
        result.set(characterId, options);
      }
    }
  }
  return result;
}

function createCampaignVehicleResolver(
  db: Firestore,
  encounterAdministratorId: string,
  observedVehicleVersions?: Map<string, ObservedCampaignVehicleVersion>,
): EncounterCampaignVehicleResolver {
  return async (campaignId, vehicleAssetId, operator) => {
    const campaignSnapshot = await db
      .collection("campaigns")
      .doc(campaignId)
      .get();
    if (!campaignSnapshot.exists) return null;
    const campaign = campaignFromDocument(
      campaignSnapshot.id,
      campaignSnapshot.data()!,
    );
    if (
      !campaign.members.some(
        (member) => member.userId === encounterAdministratorId,
      )
    ) {
      throw new EncounterCampaignAccessError(
        "O administrador do encontro precisa ser membro da campanha do veículo.",
      );
    }
    const operatorMember = campaign.members.find(
      (member) =>
        member.userId === operator.userId &&
        member.characterIds.includes(operator.characterId),
    );
    if (!operatorMember) {
      throw new EncounterCampaignAccessError(
        "O operador precisa ser um personagem vinculado à campanha.",
      );
    }

    const registrations = await db
      .collection("vehicleRegistry")
      .where("campaignId", "==", campaignId)
      .get();
    const registration = registrations.docs.find((document) => {
      const record = vehicleFromDocument(document.data());
      return record.groupAssetIds.includes(vehicleAssetId);
    });
    if (!registration) {
      throw new Error("O veículo não está registrado nesta campanha.");
    }
    const record = vehicleFromDocument(registration.data());
    if (
      record.campaignId !== campaignId ||
      !campaign.vehicleAssetIds.includes(record.assetId)
    ) {
      throw new Error(
        "O registro do veículo não pertence à campanha selecionada.",
      );
    }
    if (
      record.custody.kind === "member" &&
      (record.custody.userId !== operator.userId ||
        record.custody.characterId !== operator.characterId)
    ) {
      throw new EncounterCampaignAccessError(
        "O veículo está emprestado a outro personagem.",
      );
    }

    const ownerSnapshot = await db
      .collection("users")
      .doc(record.owner.userId)
      .collection("characters")
      .doc(record.owner.characterId)
      .get();
    if (!ownerSnapshot.exists) {
      throw new Error("A ficha proprietária do veículo não foi encontrada.");
    }
    const ownerCharacter = mapFirestoreToCharacter(
      ownerSnapshot.id,
      ownerSnapshot.data()!,
    );
    const ownerMember = campaign.members.find(
      (member) =>
        member.userId === record.owner.userId &&
        member.characterIds.includes(record.owner.characterId),
    );
    if (!ownerMember || ownerCharacter.userId !== record.owner.userId) {
      throw new Error(
        "O proprietário não possui uma ficha vinculada à campanha.",
      );
    }
    observedVehicleVersions?.set(`${campaignId}/${vehicleAssetId}`, {
      campaignId,
      campaignVersion: campaign.version,
      registryAssetId: record.assetId,
      vehicleVersion: record.version,
      ownerUserId: record.owner.userId,
      ownerCharacterId: record.owner.characterId,
      ownerVersion: ownerCharacter.version,
    });
    const ownerAssets = ownerCharacter.assets ?? [];
    const group = getAlternateVehicleGroup(ownerAssets, vehicleAssetId);
    const selectedAsset = ownerAssets.find(
      (asset) => asset.id === vehicleAssetId,
    );
    if (
      !selectedAsset ||
      selectedAsset.kind !== "equipment" ||
      selectedAsset.profile?.kind !== "vehicle" ||
      (!group &&
        (selectedAsset.alternateVehicle !== undefined ||
          ownerAssets.some(
            (asset) =>
              asset.alternateVehicle?.baseVehicleAssetId === selectedAsset.id,
          )))
    ) {
      throw new Error(
        "O grupo de veículos alternativos registrado está inválido.",
      );
    }
    const groupAssets = group?.vehicles ?? [selectedAsset];
    const groupIds = groupAssets.map((asset) => asset.id).sort();
    if (
      !selectedAsset ||
      groupIds.length !== record.groupAssetIds.length ||
      groupIds.some(
        (id, index) => id !== [...record.groupAssetIds].sort()[index],
      )
    ) {
      throw new Error(
        "O grupo de veículos mudou; atualize a campanha antes de operar.",
      );
    }

    assertCurrentStructuredVehicleFunding(ownerAssets, record);
    let custody: EncounterCampaignVehicleSnapshot["context"]["custody"];
    if (record.custody.kind === "member") {
      const custodianSnapshot = await db
        .collection("users")
        .doc(record.custody.userId)
        .collection("characters")
        .doc(record.custody.characterId)
        .get();
      if (!custodianSnapshot.exists) {
        throw new Error("A ficha custodiante do veículo não foi encontrada.");
      }
      const custodian = mapFirestoreToCharacter(
        custodianSnapshot.id,
        custodianSnapshot.data()!,
      );
      custody = {
        kind: "member",
        userId: record.custody.userId,
        characterId: record.custody.characterId,
        label: getEncounterCharacterLabel(custodian),
      };
    } else {
      custody = { kind: "campaign-storage" };
    }

    return {
      ownerCharacter,
      context: {
        campaignId: campaign.id,
        campaignName: campaign.name,
        owner: {
          userId: record.owner.userId,
          characterId: record.owner.characterId,
          label: getEncounterCharacterLabel(ownerCharacter),
        },
        custody,
      },
    };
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
  const userId = new URL(request.url).searchParams.get("userId")?.trim();
  if (!userId) {
    return NextResponse.json(
      { message: "Usuário do participante é obrigatório" },
      { status: 400 },
    );
  }

  if (!user.isAdministrator && userId !== user.uid)
    return NextResponse.json({ message: "Você só pode consultar suas próprias fichas." }, { status: 403 });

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

    const campaignVehiclesByCharacter = await campaignVehicleOptionsForUser(
      db,
      user.uid,
      userId,
    );

    const npcCampaigns =
      user.uid !== userId
        ? []
        : (
            await db
              .collection("campaigns")
              .where("memberUserIds", "array-contains", user.uid)
              .get()
          ).docs.map((snapshot) =>
            campaignFromDocument(snapshot.id, snapshot.data()),
          );
    const characters: EncounterCharacterOption[] = charactersSnapshot.docs
      .map((document) => mapFirestoreToCharacter(document.id, document.data()))
      .filter(
        (character) =>
          character.userId === userId &&
          canAdministratorUseCharacter(user.uid, userId, character, folders),
      )
      .map((character) => ({
        id: character.id,
        userId,
        label: getEncounterCharacterLabel(character),
        ...(user.uid === userId && character.identity.profileImage ? { portrait: character.identity.profileImage } : {}),
        ...(npcCampaigns.length === 0
          ? {}
          : {
              npcCampaigns: getCampaignNpcOptions(
                npcCampaigns,
                user.uid,
                userId,
                character.id,
              ),
            }),
        vehicles: [
          ...getEncounterVehicleOptions(character),
          ...(campaignVehiclesByCharacter.get(character.id) ?? []),
        ],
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
  let input;
  try {
    input = parseCreateTabletopInput(await request.json());
  } catch (cause) {
    return NextResponse.json(
      { message: cause instanceof Error ? cause.message : "Entrada inválida" },
      { status: 400 },
    );
  }

  if (!user.isAdministrator) {
    return NextResponse.json(
      { message: "Somente administradores podem criar encontros" },
      { status: 403 },
    );
  }
  if (input.hiddenFromOtherAdmins && process.env.MIDNIGHT_PRIVATE_TABLES_ENABLED !== "true") {
    return NextResponse.json({ message: "Configurações de privacidade indisponíveis." }, { status: 409 });
  }
  try {
    const db = getAdminDb();
    const userSnapshots = await Promise.all(
      input.participants.flatMap((participant) =>
        "userId" in participant && participant.userId !== undefined
          ? [db.collection("users").doc(participant.userId).get()]
          : [],
      ),
    );
    if (userSnapshots.some((snapshot) => !snapshot.exists)) {
      return NextResponse.json(
        { message: "Todos os participantes devem ser usuários existentes" },
        { status: 400 },
      );
    }

    let participants;
    const observedCharacterVersions = new Map<string, number>();
    const observedNpcCampaignVersions = new Map<string, number>();
    const observedVehicleVersions = new Map<
      string,
      ObservedCampaignVehicleVersion
    >();
    try {
      participants = await resolveEncounterParticipantDrafts(
        input.participants,
        createCharacterResolver(db, user.uid, observedCharacterVersions),
        undefined,
        createCampaignVehicleResolver(db, user.uid, observedVehicleVersions),
        async (campaignId, ownerId, characterId) => {
          const snapshot = await db
            .collection("campaigns")
            .doc(campaignId)
            .get();
          if (!snapshot.exists) {
            throw new EncounterCampaignAccessError(
              "Campanha do NPC não encontrada.",
            );
          }
          const campaign = campaignFromDocument(snapshot.id, snapshot.data()!);
          if (
            !canUseCampaignNpcSheet(campaign, user.uid, ownerId, characterId)
          ) {
            throw new EncounterCampaignAccessError(
              "A ficha do NPC deve pertencer ao GM e estar vinculada à campanha que ele administra.",
            );
          }
          const observedVersion = observedNpcCampaignVersions.get(campaignId);
          if (
            observedVersion !== undefined &&
            observedVersion !== campaign.version
          ) {
            throw new EncounterCampaignAccessError(
              "A campanha do NPC mudou durante a configuração.",
            );
          }
          observedNpcCampaignVersions.set(campaignId, campaign.version);
        },
      );
    } catch (cause) {
      return NextResponse.json(
        {
          message:
            cause instanceof Error
              ? cause.message
              : "Não foi possível resolver as fichas do encontro",
        },
        {
          status: cause instanceof EncounterCampaignAccessError ? 403 : 400,
        },
      );
    }

    const reference = db.collection("encounters").doc();
    const document = createEncounterDocument(
      { title: input.title, participants, tabletop: input.tabletop, prepareInitiative: input.prepareInitiative,
        hiddenFromOtherAdmins: input.hiddenFromOtherAdmins },
      reference.id,
      user.uid,
    );
    const admitted = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, user.uid, transaction);
      if (input.hiddenFromOtherAdmins) {
        const owner = await assertEligibleTabletopAccount(db, transaction, user.uid, true);
        if (!owner.administrator) throw new Error("Sua conta não pode criar uma mesa privada.");
      }
      for (const [key, expectedVersion] of observedCharacterVersions) {
        const separator = key.indexOf("/");
        await assertAccountNotUnderErasure(db, key.slice(0, separator), transaction);
        const snapshot = await transaction.get(
          db
            .collection("users")
            .doc(key.slice(0, separator))
            .collection("characters")
            .doc(key.slice(separator + 1)),
        );
        if (
          !snapshot.exists ||
          Number(snapshot.data()?.version ?? 0) !== expectedVersion
        ) {
          throw new Error(
            "Uma ficha mudou durante a configuração; atualize o encontro.",
          );
        }
      }
      for (const [campaignId, expectedVersion] of observedNpcCampaignVersions) {
        const snapshot = await transaction.get(
          db.collection("campaigns").doc(campaignId),
        );
        if (
          !snapshot.exists ||
          Number(snapshot.data()?.version ?? 0) !== expectedVersion
        ) {
          throw new Error(
            "A campanha do NPC mudou durante a configuração; atualize o encontro.",
          );
        }
      }
      for (const expected of observedVehicleVersions.values()) {
        const campaignSnapshot = await transaction.get(
          db.collection("campaigns").doc(expected.campaignId),
        );
        const vehicleSnapshot = await transaction.get(
          db.collection("vehicleRegistry").doc(expected.registryAssetId),
        );
        const ownerSnapshot = await transaction.get(
          db
            .collection("users")
            .doc(expected.ownerUserId)
            .collection("characters")
            .doc(expected.ownerCharacterId),
        );
        if (
          !campaignSnapshot.exists ||
          !vehicleSnapshot.exists ||
          !ownerSnapshot.exists ||
          Number(campaignSnapshot.data()?.version ?? 0) !==
            expected.campaignVersion ||
          Number(vehicleSnapshot.data()?.version ?? 0) !==
            expected.vehicleVersion ||
          Number(ownerSnapshot.data()?.version ?? 0) !== expected.ownerVersion
        ) {
          throw new Error(
            "O veículo ou a campanha mudou durante a configuração; atualize o encontro.",
          );
        }
      }
      // Only canonical tabletop admission distinguishes invitation membership
      // from GM access. Do not project legacy encounter participants into it.
      if (document.tabletop !== true) {
        transaction.create(reference, document);
        return document;
      }
      const entrantIds = document.participantUserIds.filter((uid) => uid !== user.uid);
      const accounts = await Promise.all(entrantIds.map((uid) => assertEligibleTabletopAccount(db, transaction, uid)));
      const participantUserIds = entrantIds.filter((_uid, index) => !accounts[index].administrator);
      const created = { ...document, participantUserIds };
      if (input.hiddenFromOtherAdmins) transaction.set(privateTableAccountRole(db, user.uid), {
        admin: true, disabled: false, blocked: false,
      });
      transaction.create(reference, { ...created, verifiedPlayerMemberIds: participantUserIds });
      recordTabletopCreation(transaction, reference, created, user.uid, "create-table");
      return created;
    });

    return NextResponse.json(
      { encounter: serializeEncounter(admitted) },
      { status: 201 },
    );
  } catch (cause) {
    if (cause instanceof TabletopError) return NextResponse.json({ message: cause.message }, { status: cause.status });
    console.error("[EncounterAPI] create failed", cause);
    return NextResponse.json(
      { message: "Não foi possível criar o encontro" },
      {
        status:
          cause instanceof Error && /mudou|atualize/i.test(cause.message)
            ? 409
            : 500,
      },
    );
  }
}
