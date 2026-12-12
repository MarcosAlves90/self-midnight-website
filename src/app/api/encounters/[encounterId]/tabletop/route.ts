import { DICE_RECEIPTS } from "../../tabletop-dice-receipts";
import { diceTablePreference, TABLE_DICE_SETTINGS } from "@/lib/tabletop-dice-storage";
import { prepareTabletopAuditRemoval, prepareTabletopCommitAudit } from "../../tabletop-audit-journal";
import { privateTableAccountRole } from "@/lib/private-table-account-lifecycle";
import { assertTableAccess } from "../../private-table-access";
import { applyTabletopSceneAssetCommand } from "@/services/repository/tabletop-scene-assets";
import { isTabletopSceneAssetCommand } from "@/modules/encounter-state/domain/tabletop-scene-assets";
import { NextResponse } from "next/server";
import { randomInt, randomUUID } from "node:crypto";
import { getAdminAuth, getAdminDb } from "@/lib/firebaseAdmin";
import { ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION, assertAccountNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { assertEligibleTabletopAccount, assertTabletopPlayerInvitation, canReadTabletopOwnedSheet, readTabletopOwnedSheet, type TabletopFolderVisibilityCache } from "@/lib/tabletop-account-access";
import { provenTabletopPlayerIds } from "@/lib/tabletop-membership";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { restoreAdventureEnrollment, type AdventureHeroPointBank } from "@/modules/luck/adventure-map-transfer";
import type { AdventureLuckSession } from "@/modules/luck/adventure-session";
import { canManageEncounter, resolveEncounterParticipantDrafts } from "@/services/repository/encounter-repo";
import { createCharacterEncounterParticipantId } from "@/modules/encounter-state";
import { EncounterMutationBlockedError } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import {
  addTabletopCharacter, addTabletopObject, assertTabletopCommand, changeTableVisibility, inviteToTabletop, endTabletopCombat, joinTabletopCombat, leaveTabletopCombat,
  parseTabletopCommand, placeExistingTabletopPiece, removeTabletop, removeTabletopPiece, revokeTabletopAccess, TabletopError,
} from "@/services/repository/tabletop-roster";
import { mapStoredEncounter, serializeEncounter } from "../../encounter-document";
import { verifyRequest } from "../encounter-route-support";

function sheetOfferPresentation(id: string, data: Record<string, unknown>) {
  const { identity } = mapFirestoreToCharacter(id, data);
  return {
    label: (identity.heroName.trim() || identity.name.trim() || "Ficha sem nome").slice(0, 120),
    ...(identity.profileImage ? { portrait: identity.profileImage } : {}),
  };
}

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };

export async function GET(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return NextResponse.json({ message: "Usuário não autenticado." }, { status: 401 });
  try {
    const { encounterId } = await params;
    const db = getAdminDb();
    const ref = db.collection("encounters").doc(encounterId);
    if (new URL(request.url).searchParams.get("sheets") === "1") {
      // Authorize and project the offers from the same Firestore snapshot.
      const offers = await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(ref);
        if (!snapshot.exists) throw new TabletopError(404, "Mesa não encontrada.");
        await assertTableAccess(db, transaction, snapshot.data(), actor, () => new TabletopError(404, "Mesa não encontrada."));
        const document = mapStoredEncounter(snapshot.id, snapshot.data()!);
        if (!document.tabletop || document.status !== "active")
          throw new TabletopError(409, "A mesa não está disponível.");
        const canManage = canManageEncounter(document, actor.uid, actor.isAdministrator);
        const members = new Set(document.participantUserIds);
        if (!canManage && !members.has(actor.uid)) throw new TabletopError(403, "Você não tem acesso a esta mesa.");
        const collection = ref.collection("sheetOffers");
        const offers = await transaction.get((canManage ? collection : collection.where("userId", "==", actor.uid)).limit(64));
        const visible = offers.docs.flatMap((entry) => {
          const { userId, characterId } = entry.data();
          return typeof userId === "string" && members.has(userId) && typeof characterId === "string" &&
            !userId.includes("/") && !characterId.includes("/")
            ? [{ userId, characterId }] : [];
        });
        const unavailable = new Set<string>();
        if (canManage) {
          const manager = await assertEligibleTabletopAccount(db, transaction, actor.uid);
          if (!manager.administrator) throw new TabletopError(403, "Somente um mestre pode consultar fichas compartilhadas.");
          const owners = [...new Set(visible.map(({ userId }) => userId))].filter((uid) => uid !== actor.uid);
          for (let offset = 0; offset < owners.length; offset += 8) {
            await Promise.all(owners.slice(offset, offset + 8).map(async (uid) => {
              try { await assertEligibleTabletopAccount(db, transaction, uid); }
              catch (error) {
                if (!(error instanceof TabletopError) || ![404, 409].includes(error.status)) throw error;
                unavailable.add(uid);
              }
            }));
          }
        }
        const eligible = visible.filter(({ userId }) => !unavailable.has(userId));
        const sheets = eligible.length ? await transaction.getAll(...eligible.map(({ userId, characterId }) =>
          db.collection("users").doc(userId).collection("characters").doc(characterId),
        )) : [];
        const visibilityCache: TabletopFolderVisibilityCache = new Map();
        const visibleOffers = await Promise.all(eligible.map(async (offer, index) => {
          const data = sheets[index]?.data();
          return data && await canReadTabletopOwnedSheet(db, transaction, offer.userId, actor.uid, data, visibilityCache)
            ? { ...offer, ...sheetOfferPresentation(offer.characterId, data) } : undefined;
        }));
        return visibleOffers.filter((offer) => offer !== undefined);
      }, { readOnly: true });
      return NextResponse.json({ offers }, { headers: { "Cache-Control": "private, no-store" } });
    }
    const snapshot = await ref.get();
    if (!snapshot.exists) throw new TabletopError(404, "Mesa não encontrada.");
    await assertTableAccess(db, undefined, snapshot.data(), actor, () => new TabletopError(404, "Mesa não encontrada."));
    const document = mapStoredEncounter(snapshot.id, snapshot.data()!);
    const canManage = canManageEncounter(document, actor.uid, actor.isAdministrator);
    if (!document.tabletop || document.status !== "active")
      throw new TabletopError(409, "A mesa não está disponível.");
    if (!canManage && !document.participantUserIds.includes(actor.uid))
      throw new TabletopError(403, "Sem acesso aos participantes desta mesa.");
    const memberIds = [...new Set(document.participantUserIds)].filter((uid) => uid !== document.adminId);
    const guestIds: string[] = [];
    // Firebase Auth batches at most 100 identifiers per lookup. Filter by current
    // server-side claims, not editable profile data or the role when admitted.
    for (let offset = 0; offset < memberIds.length; offset += 100) {
      const batch = memberIds.slice(offset, offset + 100);
      const { users } = await getAdminAuth().getUsers(batch.map((uid) => ({ uid })));
      // Keep already-admitted disabled accounts revocable; a stale profile
      // without an Auth record must not appear as a participant.
      const regular = new Set(users.filter((user) => user.customClaims?.admin !== true).map((user) => user.uid));
      guestIds.push(...batch.filter((uid) => regular.has(uid)));
    }
    const profiles = guestIds.length ? await db.getAll(
      ...guestIds.map((uid) => db.collection("users").doc(uid)),
    ) : [];
    const names = profiles.map((profile) => {
      const name = profile.data()?.displayName;
      const suffix = profile.id.slice(-6);
      return {
        userId: profile.id,
        label: typeof name === "string" && name.trim() && !name.includes("@") ? name.trim().slice(0, 80) : "Conta " + suffix,
      };
    });
    const counts = new Map<string, number>();
    for (const { label } of names) counts.set(label, (counts.get(label) ?? 0) + 1);
    const guests = names.map(({ userId, label }) => ({
      userId, label: counts.get(label)! > 1 ? label + " · " + userId.slice(-6) : label,
    })).sort((left, right) => left.label.localeCompare(right.label, "pt-BR"));
    return NextResponse.json({ guests }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof TabletopError)
      return NextResponse.json({ message: error.message }, { status: error.status });
    console.error("[Tabletop] guest list failed", error);
    return NextResponse.json({ message: "Não foi possível consultar o acesso à mesa." }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: Context) {
  const actor = await verifyRequest(request);
  if (!actor) return NextResponse.json({ message: "Usuário não autenticado." }, { status: 401 });

  try {
    let value: unknown;
    try { value = await request.json(); }
    catch { throw new TabletopError(400, "Atualização inválida."); }
    const command = parseTabletopCommand(value);
    const newObjectId = command.type === "add-object" ? "scene-object:" + randomUUID() : "";
    const sceneAssetId = isTabletopSceneAssetCommand(command) ? randomUUID() : "";
    // Keep dice stable when Firestore retries the same request.
    const initiativeDice: number[] = [];
    const { encounterId } = await params;
    const db = getAdminDb();
    const ref = db.collection("encounters").doc(encounterId);
    let guestId: string | undefined;

    if (command.type === "invite") {
      const initial = await ref.get();
      if (!initial.exists) throw new TabletopError(404, "Mesa não encontrada.");
      await assertTableAccess(db, undefined, initial.data(), actor, () => new TabletopError(404, "Mesa não encontrada."));
      assertTabletopCommand(mapStoredEncounter(initial.id, initial.data()!), actor.uid, command, actor.isAdministrator);
      try {
        const guest = await getAdminAuth().getUserByEmail(command.email);
        if (!guest.disabled && guest.emailVerified) guestId = guest.uid;
      } catch (error) {
        if ((error as { code?: string }).code !== "auth/user-not-found") throw error;
      }
      if (!guestId) throw new TabletopError(404, "Não foi possível adicionar essa conta. Confira se a pessoa já entrou no MidNight e verificou o e-mail.");
    }

    const next = await db.runTransaction(async (transaction) => {
      await assertAccountNotUnderErasure(db, actor.uid, transaction);
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new TabletopError(404, "Mesa não encontrada.");
      await assertTableAccess(db, transaction, snapshot.data(), actor, () => new TabletopError(404, "Mesa não encontrada."));
      const current = mapStoredEncounter(snapshot.id, snapshot.data()!);
      assertTabletopCommand(current, actor.uid, command, actor.isAdministrator);
      const adventure = current.state.standaloneAdventure;
      if ((command.type === "add-character" || command.type === "add-offered-sheet" || command.type === "add-account-sheet") && adventure?.paused)
        throw new TabletopError(409, "Ative este mapa na aventura antes de adicionar uma ficha.");
      const audit = command.type === "remove-table" ? undefined : await prepareTabletopCommitAudit(
        transaction, ref, current, snapshot.data()!, { id: actor.uid, role: actor.isAdministrator ? "gm" : "player" },
        { type: command.type, subjectIds: "characterId" in command &&
          (command.type === "offer-sheet" || command.type === "withdraw-sheet")
          ? [createCharacterEncounterParticipantId(actor.uid, command.characterId)]
          : "participantId" in command && typeof command.participantId === "string" &&
            Object.hasOwn(current.state.participants, command.participantId) ? [command.participantId] : [] },
        request.headers.get("x-midnight-command-id"),
      );
      if (audit?.invalidRequestId) throw new TabletopError(400, "Identificador de comando inválido.");
      if (audit?.duplicate) throw new TabletopError(409, "Este comando já foi registrado.");
      const writeTable = (fields: FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>) => {
        audit?.capture(fields);
        transaction.update(ref, fields);
      };
      let updated;
      let auditInitiative: { faces: number[]; count: number } | undefined;
      if (command.type === "set-visibility") {
        if (process.env.MIDNIGHT_PRIVATE_TABLES_ENABLED !== "true")
          throw new TabletopError(409, "Configurações de privacidade indisponíveis.");
        const manager = await assertEligibleTabletopAccount(db, transaction, actor.uid, true);
        if (!manager.administrator || current.adminId !== actor.uid)
          throw new TabletopError(403, "Somente o dono da mesa pode mudar a visibilidade.");
        if (command.hiddenFromOtherAdmins) {
          const bindings = await transaction.getAll(
            db.collection("standaloneAdventureMaps").doc(encounterId),
            db.collection("encounterLuck").doc(encounterId),
          );
          if (current.state.standaloneAdventure || bindings.some(binding => binding.exists))
            throw new TabletopError(409, "Desvincule a mesa da aventura antes de alterar a privacidade.");
        }
        updated = changeTableVisibility(current, command);
        if (updated !== current && command.hiddenFromOtherAdmins)
          transaction.set(privateTableAccountRole(db, actor.uid), { admin: true, disabled: false, blocked: false });
        if (updated !== current) writeTable({
          hiddenFromOtherAdmins: command.hiddenFromOtherAdmins,
          version: updated.version,
          updatedAt: updated.updatedAt,
        });
      } else if (isTabletopSceneAssetCommand(command)) {
        const manager = await assertEligibleTabletopAccount(db, transaction, actor.uid);
        if (!manager.administrator) throw new TabletopError(403, "Somente um mestre pode editar as peças da mesa.");
        try { updated = applyTabletopSceneAssetCommand(current, command, sceneAssetId); }
        catch (error) {
          if (error instanceof EncounterMutationBlockedError) throw new TabletopError(409, error.message);
          throw error;
        }
        writeTable({
          state: updated.state,
          ...(updated.session !== current.session && updated.session ? { session: updated.session } : {}),
          version: updated.version, updatedAt: updated.updatedAt,
        });
      } else if (command.type === "invite" && guestId !== undefined) {
        const manager = await assertEligibleTabletopAccount(db, transaction, actor.uid);
        if (!manager.administrator) throw new TabletopError(403, "Somente um mestre pode adicionar participantes.");
        const guest = await assertEligibleTabletopAccount(db, transaction, guestId);
        assertTabletopPlayerInvitation(guest);
        updated = inviteToTabletop(current, guestId);
        if (updated !== current) writeTable({
          participantUserIds: updated.participantUserIds,
          verifiedPlayerMemberIds: [...provenTabletopPlayerIds(snapshot.data()!), guestId],
          version: updated.version, updatedAt: updated.updatedAt,
        });
      } else if (command.type === "revoke") {
        const manager = await assertEligibleTabletopAccount(db, transaction, actor.uid);
        if (!manager.administrator) throw new TabletopError(403, "Somente um mestre pode remover participantes.");
        const transition = await transaction.get(db.collection(ACCOUNT_PRIVILEGE_MUTATIONS_COLLECTION).doc(command.userId));
        if (transition.exists) throw new TabletopError(409, "Esta conta está sendo atualizada. Tente novamente.");
        const { users } = await getAdminAuth().getUsers([{ uid: command.userId }]);
        if (users.some((user) => user.customClaims?.admin === true))
          throw new TabletopError(409, "O acesso de um administrador não depende da lista de participantes.");
        updated = revokeTabletopAccess(current, command.userId);
        const offers = await transaction.get(ref.collection("sheetOffers").where("userId", "==", command.userId));
        for (const offer of offers.docs) transaction.delete(offer.ref);
        transaction.delete(diceTablePreference(ref, command.userId));
        writeTable({
          participantUserIds: updated.participantUserIds,
          verifiedPlayerMemberIds: provenTabletopPlayerIds(snapshot.data()!).filter((uid) => uid !== command.userId),
          version: updated.version, updatedAt: updated.updatedAt,
        });
      } else if (command.type === "add-object") {
        updated = addTabletopObject(current, command, newObjectId);
        writeTable({
          state: updated.state, session: updated.session,
          version: updated.version, updatedAt: updated.updatedAt,
        });
      } else if (command.type === "remove-table") {
        updated = removeTabletop(current, command);
        const removeAudit = await prepareTabletopAuditRemoval(transaction, ref);
        const [diceSettings, diceReceipts] = await Promise.all([
          transaction.get(ref.collection(TABLE_DICE_SETTINGS)), transaction.get(ref.collection(DICE_RECEIPTS)),
        ]);
        removeAudit?.();
        for (const item of [...diceSettings.docs, ...diceReceipts.docs]) transaction.delete(item.ref);
        writeTable({ status: updated.status, version: updated.version, updatedAt: updated.updatedAt });
      } else if (command.type === "remove-piece") {
        const manager = await assertEligibleTabletopAccount(db, transaction, actor.uid);
        if (!manager.administrator) throw new TabletopError(403, "Somente o mestre pode remover peças.");
        try { updated = removeTabletopPiece(current, command); }
        catch (error) {
          if (error instanceof TabletopError) throw error;
          throw new TabletopError(409, error instanceof Error ? error.message : "Não foi possível remover a peça.");
        }
        writeTable({
          state: updated.state, ...(updated.session === undefined ? {} : { session: updated.session }),
          version: updated.version, updatedAt: updated.updatedAt,
        });
      } else if (command.type === "end-combat") {
        updated = endTabletopCombat(current, command);
        writeTable({
          state: updated.state, ...(updated.session === undefined ? {} : { session: updated.session }),
          version: updated.version, updatedAt: updated.updatedAt,
        });
      } else if (command.type === "join-combat" || command.type === "leave-combat") {
        const manager = await assertEligibleTabletopAccount(db, transaction, actor.uid);
        if (!manager.administrator) throw new TabletopError(403, "Somente o mestre pode mudar a participação no combate.");
        let rollIndex = 0;
        try {
          updated = command.type === "leave-combat" ? leaveTabletopCombat(current, command)
            : joinTabletopCombat(current, command, () => (initiativeDice[rollIndex++] ??= randomInt(1, 21)));
          if (audit && rollIndex) auditInitiative = { faces: initiativeDice.slice(0, Math.min(rollIndex, 128)), count: rollIndex };
        } catch (error) {
          if (error instanceof EncounterMutationBlockedError) throw new TabletopError(409, error.message);
          throw error;
        }
        writeTable({
          state: updated.state, version: updated.version, updatedAt: updated.updatedAt,
        });
      } else if (command.type === "offer-sheet" || command.type === "withdraw-sheet") {
        const offers = ref.collection("sheetOffers");
        const offerRef = offers.doc(createCharacterEncounterParticipantId(actor.uid, command.characterId));
        if (command.type === "offer-sheet") {
          const sheet = await transaction.get(db.collection("users").doc(actor.uid).collection("characters").doc(command.characterId));
          const raw = sheet.data();
          if (!sheet.exists || raw?.userId !== actor.uid)
            throw new TabletopError(404, "Sua ficha não foi encontrada.");
          const existing = await transaction.get(offers.limit(64));
          if (existing.size >= 64 && !existing.docs.some((entry) => entry.id === offerRef.id))
            throw new TabletopError(409, "Remova uma ficha compartilhada nesta mesa antes de compartilhar outra.");
          if (audit && !existing.docs.some((entry) => entry.id === offerRef.id &&
              entry.data().userId === actor.uid && entry.data().characterId === command.characterId)) audit.markSecondaryWrite();
          transaction.set(offerRef, { userId: actor.uid, characterId: command.characterId });
        } else {
          if (audit && (await transaction.get(offerRef)).exists) audit.markSecondaryWrite();
          transaction.delete(offerRef);
        }
        updated = { ...current, version: current.version + 1, updatedAt: new Date() };
        writeTable({ version: updated.version, updatedAt: updated.updatedAt });
      } else if (command.type === "place-existing-piece") {
        const piece = Object.hasOwn(current.state.participants, command.participantId)
          ? current.state.participants[command.participantId] : undefined;
        if (piece && !piece.position && piece.kind !== "object" && piece.userId && piece.userId !== actor.uid) {
          const manager = await assertEligibleTabletopAccount(db, transaction, actor.uid);
          if (!manager.administrator) throw new TabletopError(403, "Somente um mestre pode posicionar fichas de outra conta.");
          await assertEligibleTabletopAccount(db, transaction, piece.userId);
          if (piece.characterId) await readTabletopOwnedSheet(db, transaction, piece.userId, piece.characterId, actor.uid);
        }
        try {
          updated = placeExistingTabletopPiece(current, command);
        } catch (error) {
          if (error instanceof TabletopError) throw error;
          throw new TabletopError(409, error instanceof Error ? error.message : "Não foi possível posicionar a peça.");
        }
        writeTable({ state: updated.state, version: updated.version, updatedAt: updated.updatedAt });
      } else if (command.type === "add-character" || command.type === "add-offered-sheet" || command.type === "add-account-sheet") {
        const ownerId = command.type === "add-character" ? actor.uid : command.userId;
        const placesAnotherAccount = command.type === "add-account-sheet" || command.type === "add-offered-sheet";
        if (placesAnotherAccount) {
          // Recheck the live GM role and target eligibility in the placement transaction.
          const manager = await assertEligibleTabletopAccount(db, transaction, actor.uid);
          if (!manager.administrator) throw new TabletopError(403, "Somente um mestre pode adicionar fichas de outra conta.");
          if (ownerId !== actor.uid) await assertEligibleTabletopAccount(db, transaction, ownerId);
        }
        let claimedOffer;
        if (command.type === "add-offered-sheet" && !current.participantUserIds.includes(ownerId))
          throw new TabletopError(404, "Esta conta não participa da mesa.");
        if (placesAnotherAccount) {
          const offerRef = ref.collection("sheetOffers").doc(createCharacterEncounterParticipantId(ownerId, command.characterId));
          const offer = await transaction.get(offerRef);
          const data = offer.data();
          if (offer.exists && data?.userId === ownerId && data?.characterId === command.characterId) {
            // The same sheet may be reachable through both tray sources.
            claimedOffer = offerRef;
          } else if (command.type === "add-offered-sheet") {
            throw new TabletopError(404, "Esta ficha não está compartilhada com a mesa.");
          }
        }
        const sheet = placesAnotherAccount
          ? await readTabletopOwnedSheet(db, transaction, ownerId, command.characterId, actor.uid)
          : await transaction.get(db.collection("users").doc(ownerId).collection("characters").doc(command.characterId));
        if (!sheet.exists || sheet.data()?.userId !== ownerId)
          throw new TabletopError(404, "A ficha não foi encontrada.");
        let resolved;
        try {
          [resolved] = await resolveEncounterParticipantDrafts([{
            userId: ownerId, characterId: command.characterId,
            ...(command.type !== "add-character" || command.vehicleAssetId === undefined ? {} : { vehicleAssetId: command.vehicleAssetId }),
          }], async () => mapFirestoreToCharacter(sheet.id, sheet.data()!));
          updated = addTabletopCharacter(current, resolved, command.position);
        } catch (error) {
          if (error instanceof TabletopError) throw error;
          if (error instanceof EncounterMutationBlockedError) throw new TabletopError(409, error.message);
          throw new TabletopError(400, error instanceof Error ? error.message : "Não foi possível adicionar a ficha.");
        }
        if (adventure) {
          const snapshot = await transaction.get(db.collection("standaloneAdventures").doc(adventure.id));
          const stored = snapshot.data() as {
            session?: Pick<AdventureLuckSession, "gmId" | "activeEncounterId">;
            bank?: AdventureHeroPointBank;
            ended?: boolean;
          } | undefined;
          if (!updated.session || !stored?.bank || stored.ended ||
              stored.session?.gmId !== current.adminId || stored.session.activeEncounterId !== current.id)
            throw new TabletopError(409, "Ative este mapa na aventura antes de adicionar uma ficha.");
          updated = { ...updated, session: restoreAdventureEnrollment({
            gmId: current.adminId, status: current.status, version: updated.version,
            encounter: updated.state, session: updated.session,
          }, current.state.participants, stored.bank) };
        }
        if (claimedOffer) transaction.delete(claimedOffer);
        writeTable({
          state: updated.state, session: updated.session,
          version: updated.version, updatedAt: updated.updatedAt,
        });
      } else {
        throw new TabletopError(400, "Convite inválido.");
      }
      audit?.finish(undefined, auditInitiative);
      return updated;
    });

    return NextResponse.json({ encounter: serializeEncounter(next) });
  } catch (error) {
    if (error instanceof TabletopError)
      return NextResponse.json({ message: error.message }, { status: error.status });
    console.error("[Tabletop] update failed", error);
    return NextResponse.json({ message: "Não foi possível atualizar a mesa." }, { status: 500 });
  }
}
