import { tabletopDiceAvailable } from "../../tabletop-dice-receipts";
import { prepareCombatAudit } from "../../combat-audit";
import { assertTableAccess } from "../../private-table-access";
import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { mapFirestoreToCharacter } from "@/lib/mappers/character-mapper";
import { getEncounterParticipantUserId } from "@/modules/encounter-state";
import { projectAdventureSkill, type PreparedAdventureSkill } from "@/modules/luck/project-adventure-skill";
import { luckClientRoll, luckRank } from "@/modules/luck/luck";
import { assertAccountsNotUnderErasure } from "@/lib/account-erasure-write-guard";
import { getAdminDb } from "@/lib/firebaseAdmin";
import { decideAdventureLuck, openAdventureLuckRoll, startAdventureLuckSession, transitionAdventureLuck, type AdventureLuckRoll, type AdventureLuckSession } from "@/modules/luck/adventure-session";
import { initializeAdventureHeroPoints, transferAdventureMap, type AdventureHeroPointBank, type AdventureMapSnapshot } from "@/modules/luck/adventure-map-transfer";
import { parseStandaloneAdventureCommand } from "@/modules/luck/standalone-adventure-command";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { mapStoredEncounter } from "../../encounter-document";
import { EncounterRouteHttpError, verifyRequest } from "../encounter-route-support";

export const runtime = "nodejs";
type Context = { params: Promise<{ encounterId: string }> };

interface StoredAdventure {
  session: AdventureLuckSession;
  bank: AdventureHeroPointBank;
  observedMapRound: number;
  ended?: true;
  openRollId?: string;
}
interface AdventureReference { id: string; gmId: string; lastCheckId?: string }
interface StoredCheck {
  request: PreparedAdventureSkill;
  encounterId: string;
  ownerId: string;
  characterId: string;
  mapVersion: number;
  roll?: AdventureLuckRoll;
  initialRank: number;
  skillLabel?: string;
  cancelled?: true;
}

function checkView(data: StoredAdventure, row: StoredCheck, uid: string) {
  if (data.session.gmId !== uid && row.ownerId !== uid) return null;
  const lookup = JSON.stringify([row.ownerId, row.characterId]);
  const reserve = Object.hasOwn(data.session.pools, lookup) ? data.session.pools[lookup]
    : { startingRank: row.initialRank, spentRounds: [] };
  const roll = row.roll ? luckClientRoll(row.roll, reserve, row.initialRank) : null;
  const open = data.session.activeEncounterId === row.encounterId && data.openRollId === row.request.id && !row.cancelled;
  if (roll) roll.canSpend &&= uid === row.ownerId && open;
  return { id: row.request.id, skillId: row.request.skillId, skillLabel: row.skillLabel, participantId: row.request.participantId,
    canRoll: row.ownerId === uid && !row.roll && open, canDecide: row.ownerId === uid && open && Boolean(roll && !roll.decision), roll, cancelled: row.cancelled ?? false };
}

async function loadSkillOptions(db: FirebaseFirestore.Firestore, tx: FirebaseFirestore.Transaction,
  map: EncounterDocument, participantId: string) {
  const token = Object.hasOwn(map.state.participants, participantId) ? map.state.participants[participantId] : undefined;
  if (!token?.characterId || token.kind === "object") return [];
  const owner = getEncounterParticipantUserId(token);
  if (owner !== map.adminId && !map.participantUserIds.includes(owner)) return [];
  const sheet = await tx.get(db.collection("users").doc(owner).collection("characters").doc(token.characterId));
  if (!sheet.exists) return [];
  const character = mapFirestoreToCharacter(sheet.id, sheet.data()!);
  const snapshot = requireMap(map);
  return character.skills.flatMap(({ id, isTemplate }) => {
    if (isTemplate) return [];
    try {
      const { label } = projectAdventureSkill({ map: snapshot, ownerId: owner, character,
        check: { id: "options", participantId, skillId: id, difficulty: 15 } });
      return [{ id, label }];
    } catch { return []; }
  });
}

function reply(error: unknown) {
  return NextResponse.json({ message: error instanceof Error ? error.message : "Aventura indisponível." },
    { status: error instanceof EncounterRouteHttpError ? error.status : 409 });
}

function requireMap(document: EncounterDocument): AdventureMapSnapshot {
  if (!document.session) throw new EncounterRouteHttpError(409, "O mapa não possui uma sessão de encontro.");
  return { gmId: document.adminId, status: document.status, version: document.version,
    encounter: document.state, session: document.session };
}

function readMap(snapshot: FirebaseFirestore.DocumentSnapshot) {
  if (!snapshot.exists) throw new EncounterRouteHttpError(404, "Mapa não encontrado.");
  return mapStoredEncounter(snapshot.id, snapshot.data() ?? {});
}

function verifyMembership(map: EncounterDocument, uid: string) {
  if (map.adminId !== uid && !map.participantUserIds.includes(uid))
    throw new EncounterRouteHttpError(403, "Sem acesso ao mapa.");
}

/** Reads observe actual initiative progress without writing. The next valid
 * command persists that same observation, never counting a boundary twice. */
function observeMapRound(data: StoredAdventure, map: EncounterDocument): StoredAdventure {
  if (data.session.activeEncounterId !== map.id || !map.state.started) return data;
  const round = map.state.round;
  if (!Number.isSafeInteger(round) || round < 1 || !Number.isSafeInteger(data.observedMapRound))
    throw new EncounterRouteHttpError(409, "A rodada do mapa não é válida.");
  if (round === data.observedMapRound) return data;
  const effective = data.session.round + Math.max(0, round - data.observedMapRound);
  if (!Number.isSafeInteger(effective)) throw new EncounterRouteHttpError(409, "Limite de rodadas atingido.");
  return { ...data, observedMapRound: round, session: { ...data.session, round: effective } };
}

function view(data: StoredAdventure, mapId: string, uid: string) {
  const { session } = data;
  return { id: session.id, round: session.round, revision: session.revision, seriesPowerLevel: session.seriesPowerLevel,
    isActiveMap: !data.ended && session.activeEncounterId === mapId, ended: data.ended ?? false, hasOpenRoll: data.openRollId !== undefined,
    ...(session.gmId === uid ? { activeMapId: session.activeEncounterId } : {}) };
}

export async function GET(request: Request, { params }: Context) {
  try {
    const user = await verifyRequest(request);
    if (!user) throw new EncounterRouteHttpError(401, "Autenticação necessária.");
    const { encounterId } = await params;
    const db = getAdminDb();
    return await db.runTransaction(async (tx) => {
      const table = await tx.get(db.collection("encounters").doc(encounterId));
      await assertTableAccess(db, tx, table.data(), user, () => new EncounterRouteHttpError(404, "Mapa não encontrado."));
      const map = readMap(table);
      verifyMembership(map, user.uid);
      const binding = (await tx.get(db.collection("standaloneAdventureMaps").doc(encounterId))).data() as AdventureReference | undefined;
      const selection = binding ?? (map.adminId === user.uid
        ? (await tx.get(db.collection("standaloneAdventureActive").doc(user.uid))).data() as AdventureReference | undefined
        : undefined);
      if (!selection || selection.gmId !== map.adminId) return NextResponse.json({ adventure: null });
      const stored = (await tx.get(db.collection("standaloneAdventures").doc(selection.id))).data() as StoredAdventure | undefined;
      if (!stored || stored.session.gmId !== selection.gmId) return NextResponse.json({ adventure: null });
      const data = observeMapRound(stored, map);
      const lastCheckId = binding?.lastCheckId;
      const check = lastCheckId
        ? (await tx.get(db.collection("standaloneAdventures").doc(selection.id).collection("standaloneAdventureChecks").doc(lastCheckId))).data() as StoredCheck | undefined
        : undefined;
      const activeMap = map.adminId === user.uid && !data.ended && data.session.activeEncounterId !== map.id
        ? await tx.get(db.collection("encounters").doc(data.session.activeEncounterId))
        : undefined;
      if (activeMap) await assertTableAccess(db, tx, activeMap.data(), user, () => new EncounterRouteHttpError(404, "Mapa não encontrado."));
      const source = activeMap?.exists ? readMap(activeMap) : undefined;
      const activeMapVersion = source?.adminId === user.uid ? source.version : undefined;
      const participantId = new URL(request.url).searchParams.get("participant");
      const skillOptions = participantId && binding && map.adminId === user.uid && !data.ended &&
        data.session.activeEncounterId === map.id && !data.openRollId && map.session
        ? { participantId, options: await loadSkillOptions(db, tx, map, participantId) } : undefined;
      return NextResponse.json({ adventure: view(data, encounterId, user.uid), isLinked: Boolean(binding), activeMapVersion, skillOptions,
        check: check?.encounterId === encounterId ? checkView(data, check, user.uid) : null });
    }, { readOnly: true });
  } catch (error) { return reply(error); }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const user = await verifyRequest(request);
    if (!user) throw new EncounterRouteHttpError(401, "Autenticação necessária.");
    const { encounterId } = await params;
    let command;
    try { command = parseStandaloneAdventureCommand(await request.json()); }
    catch (error) { throw new EncounterRouteHttpError(400, (error as Error).message); }
    const db = getAdminDb();
    const adventureRef = db.collection("standaloneAdventures").doc(command.adventureId);
    let die: number | undefined;
    const rollD20 = () => die ??= randomInt(1, 21);
    const mapRef = db.collection("encounters").doc(encounterId);
    const bindingRef = db.collection("standaloneAdventureMaps").doc(encounterId);
    const legacyRef = db.collection("encounterLuck").doc(encounterId);
    const result = await db.runTransaction(async (tx) => {
      const table = await tx.get(mapRef);
      await assertTableAccess(db, tx, table.data(), user, () => new EncounterRouteHttpError(404, "Mapa não encontrado."), table.data()?.adminId === user.uid);
      const map = readMap(table);
      verifyMembership(map, user.uid);
      const gm = map.adminId === user.uid;
      const playerCommand = command.action === "roll-check" || command.action === "keep" || command.action === "luck";
      if (map.hiddenFromOtherAdmins && !map.state.standaloneAdventure)
        throw new EncounterRouteHttpError(409, "Não é possível vincular uma mesa oculta à aventura.");
      if (!gm && !playerCommand) throw new EncounterRouteHttpError(403, "Somente o mestre pode gerenciar a aventura.");
      const audit = await prepareCombatAudit(tx, mapRef, map, table.data() ?? {},
        { uid: user.uid, isAdministrator: gm && user.isAdministrator }, "adventure-" + command.action, request, command,
        (status, message) => new EncounterRouteHttpError(status, message), { privateRecord: true });
      const activeRef = db.collection("standaloneAdventureActive").doc(map.adminId);
      if ((map.status !== "active" && command.action !== "end") || !map.session || map.state.interposeWindow)
        throw new EncounterRouteHttpError(409, "O mapa não está disponível para a aventura.");
      await assertAccountsNotUnderErasure(db, [map.adminId, ...map.participantUserIds], tx);
      const [linked, legacy, stored, active] = await Promise.all([tx.get(bindingRef), tx.get(legacyRef), tx.get(adventureRef), tx.get(activeRef)]);
      const binding = linked.data() as AdventureReference | undefined;
      const previousAdventure = active.data() as AdventureReference | undefined;
      const prior = stored.data() as StoredAdventure | undefined;
      const data = prior ? observeMapRound(prior, map) : undefined;
      if (legacy.exists || (binding && (binding.id !== command.adventureId || binding.gmId !== map.adminId)))
        throw new EncounterRouteHttpError(409, "Este mapa já pertence a outra aventura.");
      if (command.action === "start") {
        if (data && binding?.id === command.adventureId && data.session.gmId === user.uid &&
            data.session.activeEncounterId === encounterId && data.session.seriesPowerLevel === command.seriesPowerLevel)
          return { ...view(data, encounterId, user.uid), replay: true };
        if (data || previousAdventure || binding || map.version !== command.expectedVersion)
          throw new EncounterRouteHttpError(409, "A aventura ou mapa mudou; consulte a sessão novamente.");
        const opened = initializeAdventureHeroPoints(requireMap(map));
        const created: StoredAdventure = {
          session: startAdventureLuckSession({ id: command.adventureId, gmId: user.uid, encounterId,
            seriesPowerLevel: command.seriesPowerLevel }),
          bank: opened.bank, observedMapRound: map.state.round,
        };
        tx.create(adventureRef, created);
        tx.create(bindingRef, { id: command.adventureId, gmId: user.uid });
        tx.create(activeRef, { id: command.adventureId, gmId: user.uid });
        const patch = { state: { ...map.state, standaloneAdventure: { id: command.adventureId, paused: false } },
          session: opened.session, version: map.version + 1, updatedAt: new Date() };
        tx.update(mapRef, patch);
        audit.record(patch, true);
        return view(created, encounterId, user.uid);
      }
      if (!data || data.session.gmId !== map.adminId || previousAdventure?.id !== command.adventureId)
        throw new EncounterRouteHttpError(409, "A aventura mudou.");
      if ("id" in command) {
        const checkRef = adventureRef.collection("standaloneAdventureChecks").doc(command.id);
        const existing = (await tx.get(checkRef)).data() as StoredCheck | undefined;
        const session = data.session;
        if (existing?.encounterId === encounterId && existing.ownerId === user.uid &&
            (command.action === "keep" || command.action === "luck") && existing.roll?.decision === command.action) {
          return { ...view(data, encounterId, user.uid), check: checkView(data, existing, user.uid), replay: true };
        }
        if (!binding || session.activeEncounterId !== encounterId ||
            map.version !== command.expectedVersion || session.revision !== command.revision)
          throw new EncounterRouteHttpError(409, "O mapa ou a aventura mudou. Consulte o teste novamente.");
        if (command.action === "cancel-check") {
          if (!existing || data.openRollId !== command.id || existing.encounterId !== encounterId)
            throw new EncounterRouteHttpError(409, "Este teste não está aberto.");
          const closed = { session: { ...session, revision: session.revision + 1 }, bank: data.bank,
            observedMapRound: data.observedMapRound };
          tx.set(checkRef, { ...existing, cancelled: true });
          tx.set(adventureRef, closed);
          audit.record({}, true);
          return view(closed, encounterId, user.uid);
        }
        if (command.action === "prepare-check") {
          if (existing || data.openRollId !== undefined)
            throw new EncounterRouteHttpError(409, "Já existe um teste aberto ou este identificador foi usado.");
        } else if (!existing || existing.ownerId !== user.uid || existing.encounterId !== encounterId ||
            data.openRollId !== command.id || existing.cancelled || existing.mapVersion !== map.version) {
          throw new EncounterRouteHttpError(409, "Este teste não está disponível para o jogador neste mapa.");
        }
        const input = command.action === "prepare-check" ? command : existing!.request;
        const token = Object.hasOwn(map.state.participants, input.participantId)
          ? map.state.participants[input.participantId] : undefined;
        if (!token?.characterId || token.kind === "object")
          throw new EncounterRouteHttpError(409, "O participante não possui uma ficha vinculada.");
        const ownerId = getEncounterParticipantUserId(token);
        if (ownerId !== map.adminId && !map.participantUserIds.includes(ownerId))
          throw new EncounterRouteHttpError(403, "A ficha não faz parte deste mapa.");
        const sheet = await tx.get(db.collection("users").doc(ownerId).collection("characters").doc(token.characterId));
        if (!sheet.exists) throw new EncounterRouteHttpError(404, "Ficha não encontrada.");
        const character = mapFirestoreToCharacter(sheet.id, sheet.data()!);
        const projected = projectAdventureSkill({ map: requireMap(map), ownerId, character, check: input });
        const rank = luckRank(character.advantages, session.seriesPowerLevel);
        if (command.action === "prepare-check") {
          const request = { id: input.id, participantId: input.participantId, skillId: input.skillId, difficulty: input.difficulty };
          const check: StoredCheck = { request, encounterId, ownerId, characterId: character.id, mapVersion: map.version,
            initialRank: rank, skillLabel: projected.label };
          const next = { ...data, session: { ...session, revision: session.revision + 1 }, openRollId: command.id };
          tx.create(checkRef, check);
          tx.set(adventureRef, next);
          tx.update(bindingRef, { lastCheckId: command.id });
          audit.record({}, true);
          return { ...view(next, encounterId, user.uid), check: checkView(next, check, user.uid) };
        }
        if (!existing || existing.characterId !== character.id || ownerId !== user.uid)
          throw new EncounterRouteHttpError(403, "Somente o titular da ficha pode decidir este teste.");
        if (command.action === "roll-check") {
          if (existing.roll) return { ...view(data, encounterId, user.uid), check: checkView(data, existing, user.uid), replay: true };
          const roll = openAdventureLuckRoll(session, { ...projected, revision: session.revision, initialD20: audit.roll(rollD20)() });
          const recorded = { ...existing, roll, initialRank: Math.min(existing.initialRank, rank) };
          const next = { ...data, session: { ...session, revision: session.revision + 1 } };
          tx.set(checkRef, recorded);
          tx.set(adventureRef, next);
          audit.record({}, true);
          return { ...view(next, encounterId, user.uid), check: checkView(next, recorded, user.uid),
            ...(map.tabletop && tabletopDiceAvailable() ? { presentationD20: roll.initialD20 } : {}) };
        }
        if ((command.action !== "keep" && command.action !== "luck") || !existing.roll)
          throw new EncounterRouteHttpError(409, "Role o teste primeiro.");
        const decided = decideAdventureLuck(session, existing.roll, {
          revision: session.revision, encounterId, userId: user.uid,
          activeParticipantId: map.state.started ? map.state.activeParticipantId : existing.roll.participantId,
          decision: command.action, currentRank: Math.min(existing.initialRank, rank),
        }, audit.roll(rollD20));
        const next = { session: decided.session, bank: data.bank, observedMapRound: data.observedMapRound };
        const finalized = { ...existing, roll: decided.roll };
        tx.set(checkRef, finalized);
        tx.set(adventureRef, next);
        audit.record({}, true);
        return { ...view(next, encounterId, user.uid), check: checkView(next, finalized, user.uid),
          ...(map.tabletop && tabletopDiceAvailable() && command.action === "luck" &&
            decided.roll.rerolledD20 !== undefined ? { presentationD20: decided.roll.rerolledD20 } : {}) };
      }
      if (map.version !== command.expectedVersion || data.session.revision !== command.revision || data.openRollId !== undefined)
        throw new EncounterRouteHttpError(409, "A aventura mudou ou ainda tem um teste pendente.");
      if (command.action === "end") {
        if (data.session.activeEncounterId !== map.id || !binding)
          throw new EncounterRouteHttpError(409, "Encerre a aventura no mapa ativo.");
        const ended = { ...data, ended: true as const, session: { ...data.session, revision: data.session.revision + 1 } };
        tx.set(adventureRef, ended);
        tx.delete(activeRef);
        const patch = map.status === "active" ? { state: { ...map.state, standaloneAdventure: { id: command.adventureId, paused: true } },
          version: map.version + 1, updatedAt: new Date() } : undefined;
        if (patch) tx.update(mapRef, patch);
        audit.record(patch ?? {}, true);
        return view(ended, encounterId, user.uid);
      }
      if (command.action === "advance-round") {
        if (data.session.activeEncounterId !== map.id) throw new EncounterRouteHttpError(409, "Este mapa não está ativo.");
        if (map.state.started) throw new EncounterRouteHttpError(409, "As rodadas do encontro já contam automaticamente.");
        const next = { ...data, session: transitionAdventureLuck(data.session, {
          gmId: user.uid, revision: command.revision, verifiedEncounterId: encounterId, advanceRound: true,
        }) };
        tx.set(adventureRef, next);
        audit.record({}, true);
        return view(next, encounterId, user.uid);
      }
      if (command.action !== "activate-map") throw new EncounterRouteHttpError(400, "Ação da aventura inválida.");
      const previousRef = db.collection("encounters").doc(data.session.activeEncounterId);
      const previousSnapshot = previousRef.id === map.id ? table : await tx.get(previousRef);
      await assertTableAccess(db, tx, previousSnapshot.data(), user, () => new EncounterRouteHttpError(404, "Mapa não encontrado."), true);
      const previous = previousRef.id === map.id ? map : readMap(previousSnapshot);
      if (previous.state.interposeWindow) throw new EncounterRouteHttpError(409, "Resolva a reação no mapa anterior.");
      await assertAccountsNotUnderErasure(db, [previous.adminId, ...previous.participantUserIds], tx);
      const observed = observeMapRound(data, previous);
      const moved = transferAdventureMap({ adventure: observed.session, previous: requireMap(previous), target: requireMap(map),
        revision: command.revision, gmId: user.uid, bank: data.bank, hasOpenRoll: false,
        expectedPreviousVersion: command.expectedPreviousVersion, expectedTargetVersion: command.expectedVersion });
      if (moved.adventure === observed.session) return view(observed, encounterId, user.uid);
      const departing = previousRef.id !== mapRef.id && previous.status === "active"
        ? await prepareCombatAudit(tx, previousRef, previous, previousSnapshot.data() ?? {},
            { uid: user.uid, isAdministrator: user.isAdministrator }, "adventure-deactivate-map", request, {},
            (status, message) => new EncounterRouteHttpError(status, message), { privateRecord: true }) : undefined;
      const now = new Date();
      const next = { session: moved.adventure, bank: moved.bank, observedMapRound: map.state.round };
      tx.set(adventureRef, next);
      if (!linked.exists) tx.create(bindingRef, { id: command.adventureId, gmId: user.uid });
      if (previous.status === "active" && previousRef.id !== mapRef.id) {
        const departure = { state: { ...previous.state, standaloneAdventure: { id: command.adventureId, paused: true } },
          version: previous.version + 1, updatedAt: now };
        tx.update(previousRef, departure);
        departing?.record(departure, true);
      }
      const arrival = { state: { ...map.state, standaloneAdventure: { id: command.adventureId, paused: false } },
        session: moved.targetSession, version: map.version + 1, updatedAt: now };
      tx.update(mapRef, arrival);
      audit.record(arrival, true);
      return view(next, encounterId, user.uid);
    });
    return NextResponse.json({ adventure: result });
  } catch (error) { return reply(error); }
}
