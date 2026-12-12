import { parseTabletopSceneAssetCommand } from "@/modules/encounter-state/domain/tabletop-scene-assets";
import { getTabletopPlacementError } from "@/modules/encounter-state/domain/tabletop-placement";
import { applyEncounterEvent, getEncounterParticipantUserId, isCreatedObjectParticipant } from "@/modules/encounter-state";
import { INANIMATE_OBJECT_MATERIAL_TOUGHNESS } from "@/modules/session-state";
import { AID_SOURCE } from "@/modules/combat-actions/domain/execute-aid";
import { expireIncomingAttackTradeoffStance } from "@/modules/session-state/domain/attack-tradeoff-stance";
import { clearDeflectForIncomingTurn } from "@/modules/encounter-session-state/application/execute-deflect";
import { expireRecoverDefenseOnIncomingTurn } from "@/modules/encounter-session-state/application/execute-encounter-recover";
import { reconcileSensoryDefenseWindows } from "@/modules/power-uses/domain/sensory-defense-window";
import { clearDepartedTokenLinks } from "@/modules/encounter-session-state/application/scene-summon-lifecycle";
import { changeEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import { pruneEncounterConcentration } from "@/modules/encounter-session-state/application/prune-encounter-concentration";
import { reconcileSustainedEncounterEffects } from "@/modules/encounter-session-state/application/reconcile-sustained-personal-effects";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { compareInitiativeParticipants, resolveInitiativeCheck, resolveInitiativeTies, type InitiativeRoller } from "@/modules/encounter-state/domain/initiative";
import { canTakeInitiativeTurn } from "@/modules/encounter-state/domain/scene-summon-readiness";
import {
  createEncounterDocument,
  canManageEncounter,
  type EncounterDocument,
  type ResolvedEncounterParticipant,
  type TabletopCommand,
  type TabletopPlacement,
} from "./encounter-repo";

export class TabletopError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const LIMIT = 64;

export function parseTabletopCommand(value: unknown): TabletopCommand {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new TabletopError(400, "Atualização inválida.");
  const input = value as Record<string, unknown>;
  const asset = parseTabletopSceneAssetCommand(input);
  if (asset) return asset;
  if (input.type === "add-object" && Object.keys(input).every((key) => ["type", "label", "material"].includes(key))) {
    const label = typeof input.label === "string" ? input.label.trim() : "";
    const material = input.material;
    if (!label || label.length > 80 || typeof material !== "string" ||
        !Object.hasOwn(INANIMATE_OBJECT_MATERIAL_TOUGHNESS, material))
      throw new TabletopError(400, "Informe um nome e um material válidos para o objeto.");
    return { type: "add-object", label, material: material as keyof typeof INANIMATE_OBJECT_MATERIAL_TOUGHNESS };
  }
  if (input.type === "set-visibility" && Object.keys(input).every((key) => ["type", "hiddenFromOtherAdmins", "expectedVersion"].includes(key)) &&
      typeof input.hiddenFromOtherAdmins === "boolean" && typeof input.expectedVersion === "number" &&
      Number.isSafeInteger(input.expectedVersion) && input.expectedVersion >= 1) {
    return { type: "set-visibility", hiddenFromOtherAdmins: input.hiddenFromOtherAdmins, expectedVersion: input.expectedVersion };
  }
  if (input.type === "invite" && Object.keys(input).every((key) => ["type", "email"].includes(key))) {
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new TabletopError(400, "Informe o e-mail usado pela pessoa no MidNight.");
    return { type: "invite", email };
  }
  const id = (id: unknown): id is string =>
    typeof id === "string" && id.length > 0 && id.length <= 128 &&
    id.trim() === id && id !== "." && id !== ".." && !id.includes("/") && !/[\x00-\x1f]/.test(id);
  const readPlacementVersion = (): number => {
    if (typeof input.expectedVersion !== "number" || !Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1)
      throw new TabletopError(400, "Informe a versão da mesa antes de posicionar.");
    return input.expectedVersion;
  };
  const placement = (): TabletopPlacement | undefined => {
    if (input.position === undefined) {
      if (input.expectedVersion !== undefined) throw new TabletopError(400, "Versão sem posição.");
      return undefined;
    }
    const point = input.position as Partial<TabletopPlacement> | null;
    if (!point || typeof point !== "object" || Array.isArray(point) ||
        Object.keys(point).length !== 2 || typeof point.x !== "number" || typeof point.y !== "number" ||
        !Number.isSafeInteger(point.x) || !Number.isSafeInteger(point.y) || point.x % 5 !== 0 || point.y % 5 !== 0)
      throw new TabletopError(400, "Escolha uma casa válida da grade.");
    return { x: point.x, y: point.y };
  };
  if (input.type === "place-existing-piece" && id(input.participantId) &&
      Object.keys(input).every((key) => ["type", "participantId", "position", "expectedVersion"].includes(key))) {
    const position = placement();
    if (position) return { type: "place-existing-piece", participantId: input.participantId, position, expectedVersion: readPlacementVersion() };
  }
  if (input.type === "remove-piece" && id(input.participantId) &&
      Object.keys(input).every((key) => ["type", "participantId", "expectedVersion"].includes(key)) &&
      typeof input.expectedVersion === "number" && Number.isSafeInteger(input.expectedVersion) && input.expectedVersion > 0)
    return { type: "remove-piece", participantId: input.participantId, expectedVersion: input.expectedVersion };
  if (input.type === "remove-table" &&
      Object.keys(input).every((key) => key === "type" || key === "expectedVersion") &&
      typeof input.expectedVersion === "number" && Number.isSafeInteger(input.expectedVersion) && input.expectedVersion > 0)
    return { type: "remove-table", expectedVersion: input.expectedVersion };
  if ((input.type === "offer-sheet" || input.type === "withdraw-sheet") && id(input.characterId) &&
      Object.keys(input).every((key) => ["type", "characterId"].includes(key)))
    return { type: input.type, characterId: input.characterId };
  if (input.type === "add-account-sheet" && id(input.userId) && id(input.characterId) &&
      Object.keys(input).every((key) => ["type", "userId", "characterId", "position", "expectedVersion"].includes(key))) {
    const position = placement();
    if (position) return { type: input.type, userId: input.userId, characterId: input.characterId, position, expectedVersion: readPlacementVersion() };
  }
  if (input.type === "add-offered-sheet" && id(input.userId) && id(input.characterId) &&
      Object.keys(input).every((key) => ["type", "userId", "characterId", "position", "expectedVersion"].includes(key))) {
    const position = placement();
    return { type: input.type, userId: input.userId, characterId: input.characterId, ...(position ? { position, expectedVersion: readPlacementVersion() } : {}) };
  }
  if (input.type === "end-combat" &&
      Object.keys(input).every((key) => key === "type" || key === "expectedVersion") &&
      typeof input.expectedVersion === "number" && Number.isSafeInteger(input.expectedVersion) && input.expectedVersion > 0)
    return { type: "end-combat", expectedVersion: input.expectedVersion };
  if ((input.type === "join-combat" || input.type === "leave-combat") && id(input.participantId) &&
      Object.keys(input).every((key) => ["type", "participantId", "expectedVersion"].includes(key)) &&
      typeof input.expectedVersion === "number" && Number.isSafeInteger(input.expectedVersion) && input.expectedVersion > 0)
    return { type: input.type, participantId: input.participantId, expectedVersion: input.expectedVersion };
  if (input.type === "revoke" && id(input.userId) &&
      Object.keys(input).every((key) => ["type", "userId"].includes(key)))
    return { type: "revoke", userId: input.userId };
  if (input.type === "add-character" &&
      Object.keys(input).every((key) => ["type", "characterId", "vehicleAssetId", "position", "expectedVersion"].includes(key)) &&
      id(input.characterId) && (input.vehicleAssetId === undefined || id(input.vehicleAssetId))) {
    const position = placement();
    return {
      type: "add-character",
      characterId: input.characterId,
      ...(input.vehicleAssetId === undefined ? {} : { vehicleAssetId: input.vehicleAssetId }),
      ...(position ? { position, expectedVersion: readPlacementVersion() } : {}),
    };
  }
  throw new TabletopError(400, "Atualização inválida.");
}

export function assertTabletopCommand(
  document: EncounterDocument,
  uid: string,
  command: TabletopCommand,
  isSiteAdministrator = false,
): void {
  const host = canManageEncounter(document, uid, isSiteAdministrator);
  const member = document.participantUserIds.includes(uid);
  if (command.type === "set-visibility" && document.adminId !== uid)
    throw new TabletopError(403, "Somente o dono da mesa pode mudar a visibilidade.");
  const mayUpdate = command.type === "offer-sheet" || command.type === "withdraw-sheet"
    ? member : command.type === "add-character" && !command.position ? host || member : host;
  if (!mayUpdate)
    throw new TabletopError(403, "Você não tem permissão para esta atualização.");
  if (!document.tabletop || document.status !== "active")
    throw new TabletopError(409, "A mesa não está disponível para esta atualização.");
  if ((command.type === "place-existing-piece" || command.type === "add-account-sheet" ||
      ((command.type === "add-character" || command.type === "add-offered-sheet") && command.position)) &&
      command.expectedVersion !== document.version)
    throw new TabletopError(409, "A mesa mudou. Confira a posição e tente novamente.");
  if ((command.type === "add-character" || command.type === "add-offered-sheet" || command.type === "add-account-sheet") && !document.session)
    throw new TabletopError(409, "Esta mesa não está disponível para adicionar fichas.");
}

export function changeTableVisibility(
  document: EncounterDocument,
  command: Extract<TabletopCommand, { type: "set-visibility" }>,
): EncounterDocument {
  if (command.expectedVersion !== document.version)
    throw new TabletopError(409, "A mesa mudou. Confira a visibilidade antes de tentar novamente.");
  if (Boolean(document.hiddenFromOtherAdmins) === command.hiddenFromOtherAdmins) return document;
  const next = { ...document, version: document.version + 1, updatedAt: new Date() };
  if (command.hiddenFromOtherAdmins) next.hiddenFromOtherAdmins = true;
  else delete next.hiddenFromOtherAdmins;
  return next;
}

export function inviteToTabletop(document: EncounterDocument, uid: string): EncounterDocument {
  if (document.adminId === uid || document.participantUserIds.includes(uid)) return document;
  if (document.participantUserIds.length >= LIMIT)
    throw new TabletopError(409, "A mesa atingiu o limite de participantes.");
  return {
    ...document,
    participantUserIds: [...document.participantUserIds, uid],
    version: document.version + 1,
    updatedAt: new Date(),
  };
}

export function revokeTabletopAccess(document: EncounterDocument, uid: string): EncounterDocument {
  if (uid === document.adminId)
    throw new TabletopError(409, "O criador não pode sair da própria mesa.");
  if (!document.participantUserIds.includes(uid))
    throw new TabletopError(404, "Essa conta não está na lista de acesso da mesa.");
  if (Object.values(document.state.participants).some((entry) =>
    entry.kind !== "object" && getEncounterParticipantUserId(entry) === uid))
    throw new TabletopError(409, "Essa pessoa ainda tem uma ficha nesta mesa. Remova a peça antes de revogar o acesso.");
  return {
    ...document,
    participantUserIds: document.participantUserIds.filter((id) => id !== uid),
    version: document.version + 1,
    updatedAt: new Date(),
  };
}

export function addTabletopCharacter(
  document: EncounterDocument,
  participant: ResolvedEncounterParticipant,
  position?: TabletopPlacement,
): EncounterDocument {
  if (!document.session || !participant.userId)
    throw new TabletopError(409, "A mesa não está disponível para adicionar fichas.");
  const addition = createEncounterDocument(
    { title: document.title, tabletop: true, participants: [participant] },
    document.id, document.adminId,
  );
  const id = Object.keys(addition.state.participants)[0];
  if (Object.hasOwn(document.state.participants, id))
    throw new TabletopError(409, "Esta ficha já está na mesa.");
  if (Object.keys(document.state.participants).length >= LIMIT)
    throw new TabletopError(409, "A mesa atingiu o limite de peças.");
  const addedState = applyEncounterEvent(document.state, {
    type: "add-participant", participant: document.state.started
      ? { ...addition.state.participants[id], sceneOnly: true }
      : addition.state.participants[id],
  }).state;
  if (position) {
    assertEncounterMutationAllowed(document.state);
    const error = getTabletopPlacementError(document, position, id, addition.state.participants[id].sizeRank);
    if (error) throw new TabletopError(409, error);
  }
  const state = position ? applyEncounterEvent(addedState, { type: "set-position", participantId: id, position }).state : addedState;
  const session = addition.session!;
  const equipmentLifecycle = session.equipmentLifecycle;
  return {
    ...document,
    state,
    session: {
      ...document.session,
      participants: { ...document.session.participants, ...session.participants },
      ...(equipmentLifecycle ? {
        equipmentLifecycle: { ...document.session.equipmentLifecycle, ...equipmentLifecycle },
      } : {}),
    },
    version: document.version + 1,
    updatedAt: new Date(),
  };
}

export function placeExistingTabletopPiece(
  document: EncounterDocument,
  { participantId, position, expectedVersion }: Extract<TabletopCommand, { type: "place-existing-piece" }>,
): EncounterDocument {
  if (document.version !== expectedVersion)
    throw new TabletopError(409, "A mesa mudou. Confira a posição e tente novamente.");
  const participant = Object.hasOwn(document.state.participants, participantId) && document.state.participants[participantId];
  if (!participant || participant.position)
    throw new TabletopError(409, "Esta peça não está mais disponível para posicionar.");
  assertEncounterMutationAllowed(document.state);
  const error = getTabletopPlacementError(document, position, participantId);
  if (error) throw new TabletopError(409, error);
  const state = applyEncounterEvent(document.state, { type: "set-position", participantId, position }).state;
  return { ...document, state, version: document.version + 1, updatedAt: new Date() };
}

/** A detached object goes back into the table's piece tray. Removing a sheet
 * token instead releases its roster slot; the character record is not changed.
 * Never advance a combat implicitly: the normal turn path settles timed effects. */
export function removeTabletopPiece(
  document: EncounterDocument,
  { participantId: id, expectedVersion }: Extract<TabletopCommand, { type: "remove-piece" }>,
): EncounterDocument {
  const { state } = document;
  if (document.version !== expectedVersion)
    throw new TabletopError(409, "A mesa mudou. Confira a peça e tente novamente.");
  const piece = Object.hasOwn(state.participants, id) ? state.participants[id] : undefined;
  if (!piece || !piece.position || isCreatedObjectParticipant(state, id))
    throw new TabletopError(409, "Esta peça não pode ser removida do mapa.");
  assertEncounterMutationAllowed(state);
  if (state.activeParticipantId === id)
    throw new TabletopError(409, "Encerre o turno desta ficha antes de remover a peça.");
  if (state.pendingDisarmCounter?.round === state.round)
    throw new TabletopError(409, "Resolva a reação de Desarmar antes de remover uma peça.");
  if (state.standaloneAdventure && piece.characterId)
    throw new TabletopError(409, "A ficha permanece no histórico desta aventura.");
  if (state.sceneSummons?.some((source) => source.casterId === id || source.token === id))
    throw new TabletopError(409, "Encerre a invocação associada antes de remover esta peça.");
  const apply = (updated: EncounterDocument["state"], session = document.session): EncounterDocument => ({
    ...document, state: updated, ...(session === undefined ? {} : { session }),
    version: document.version + 1, updatedAt: new Date(),
  });
  if (piece.kind === "object") {
    const { position: _position, positionLocked: _positionLocked, ...parked } = piece;
    const blockers = state.perceptionBlockers?.filter((blocker) => blocker.participantId !== id);
    const next = { ...state, participants: { ...state.participants, [id]: parked } };
    if (blockers?.length) next.perceptionBlockers = blockers;
    else delete next.perceptionBlockers;
    return apply(next);
  }

  const omit = <T,>(rows: Readonly<Record<string, T>>) => {
    const { [id]: _entry, ...rest } = rows;
    return rest;
  };
  let released = state;
  for (const holder of Object.values(state.participants)) {
    if (holder.grabHold && (holder.id === id || holder.grabHold.targetId === id))
      released = changeEncounterGrabHold(released, holder.id, null);
  }
  const reduced = applyEncounterEvent({ ...released, started: false, activeParticipantId: null, actionsByParticipant: {} }, {
    type: "remove-participant", participantId: id,
  }).state;
  const initiativeOrder = state.initiativeOrder.filter((entry) => entry !== id);
  const delays = state.delayedTurnsByParticipant;
  const next = pruneEncounterConcentration(clearDepartedTokenLinks({
    ...reduced, started: state.started, activeParticipantId: state.activeParticipantId,
    initiativeOrder, actionsByParticipant: omit(state.actionsByParticipant),
    ...(delays ? { delayedTurnsByParticipant: Object.fromEntries(Object.entries(omit(delays))
      .map(([key, delay]) => [key, { ...delay, initiativeIndex: initiativeOrder.indexOf(key) }])) } : {}),
    ...(state.surpriseRound ? { surpriseRound: { actingIds: state.surpriseRound.actingIds.filter((entry) => entry !== id) } } : {}),
    ...(state.verifiedMovementByParticipant ? { verifiedMovementByParticipant: omit(state.verifiedMovementByParticipant) } : {}),
    ...(state.recoverUsedByParticipant ? { recoverUsedByParticipant: omit(state.recoverUsedByParticipant) } : {}),
  }, id));
  if (!document.session) return apply(next);
  const settled = reconcileSustainedEncounterEffects(next, {
    ...document.session,
    participants: omit(document.session.participants),
    ...(document.session.equipmentLifecycle ? { equipmentLifecycle: omit(document.session.equipmentLifecycle) } : {}),
  });
  return apply(settled.encounter, settled.session);
}

export function addTabletopObject(
  document: EncounterDocument, command: Extract<TabletopCommand, { type: "add-object" }>,
  id: string,
  position?: TabletopPlacement,
): EncounterDocument {
  if (!document.session || document.state.standaloneAdventure?.paused)
    throw new TabletopError(409, "Ative esta mesa antes de adicionar um objeto.");
  assertEncounterMutationAllowed(document.state);
  if (Object.keys(document.state.participants).length >= LIMIT)
    throw new TabletopError(409, "A mesa atingiu o limite de peças.");
  const addition = createEncounterDocument({
    title: document.title, tabletop: true, participants: [{
      kind: "object", participantId: id, label: command.label, initiative: 0,
      objectProfile: {
        material: command.material,
        baseToughness: INANIMATE_OBJECT_MATERIAL_TOUGHNESS[command.material],
        thicknessRankAdjustment: 0,
      },
    }],
  }, document.id, document.adminId);
  let state = applyEncounterEvent(document.state, {
    type: "add-participant", participant: addition.state.participants[id],
  }).state;
  if (position) {
    const error = getTabletopPlacementError(document, position, id);
    if (error) throw new TabletopError(409, error);
    state = applyEncounterEvent(state, { type: "set-position", participantId: id, position }).state;
  }
  return {
    ...document, state, version: document.version + 1, updatedAt: new Date(),
    session: { ...document.session, participants: {
      ...document.session.participants, ...addition.session!.participants,
    } },
  };
}

/** Deluxe Hero's Handbook p. 235: newcomers roll once and enter the existing
 * order; they never cause the current combatants to reroll their initiative.
 * For a die tie, compute the newcomer's relative slot among the tied entries
 * while retaining the established order of all those entries. */
export function joinTabletopCombat(
  document: EncounterDocument, command: Extract<TabletopCommand, { type: "join-combat" }>,
  roll: InitiativeRoller,
): EncounterDocument {
  const state = document.state;
  if (document.version !== command.expectedVersion)
    throw new TabletopError(409, "A mesa mudou. Confira a ordem e tente novamente.");
  if (!state.started || !document.session || !state.activeParticipantId || state.standaloneAdventure?.paused)
    throw new TabletopError(409, "Não há combate ativo nesta mesa.");
  assertEncounterMutationAllowed(state);
  const id = command.participantId;
  const entrant = Object.hasOwn(state.participants, id) ? state.participants[id] : undefined;
  if (!entrant || entrant.kind === "object" || entrant.sceneOnly !== true ||
      document.session.participants[id]?.kind !== "character")
    throw new TabletopError(409, "Escolha um personagem com ficha que ainda não esteja neste combate.");

  if (entrant.combatWithdrawn) {
    if (!state.initiativeOrder.includes(id))
      throw new TabletopError(409, "A posição desta ficha na iniciativa não está disponível.");
    const { sceneOnly: _sceneOnly, combatWithdrawn: _withdrawn, ...participant } = entrant;
    const activeIndex = state.initiativeOrder.indexOf(state.activeParticipantId);
    // A withdrawn character can miss initialization at a round transition.
    // Restore only an upcoming, unspent normal turn in a newer round.
    const upcomingNormalTurn = !state.surpriseRound && state.round > _withdrawn.round &&
      activeIndex >= 0 && state.initiativeOrder.indexOf(id) > activeIndex &&
      state.completedTurnRoundByParticipant?.[id] !== state.round;
    return { ...document, version: document.version + 1, updatedAt: new Date(), state: {
      ...state, participants: { ...state.participants, [id]: participant },
      ...(upcomingNormalTurn ? { actionsByParticipant: {
        ...state.actionsByParticipant, [id]: { standard: 1, move: 1, free: 1 },
      } } : {}),
    } };
  }

  if (!entrant.initiativeProfile)
    throw new TabletopError(409, "Esta ficha não tem iniciativa disponível.");
  const checked = resolveInitiativeCheck(entrant.initiativeProfile, roll);
  const order = state.initiativeOrder.filter((row) => row !== id);
  const where = order.flatMap((row, index) => canTakeInitiativeTurn(state, row) || state.participants[row]?.combatWithdrawn
    ? [{ index, row: state.participants[row] }] : []);
  const { dodge, agility, awareness } = checked.initiativeTieBreak;
  const tied = where.filter(({ row }) => {
    const other = row.initiativeTieBreak ?? row.initiativeProfile;
    return !row.seizeInitiativeUsed && row.initiative === checked.initiative && other?.dodge === dodge &&
      other.agility === agility && other.awareness === awareness;
  });
  let initiativeTieBreak = checked.initiativeTieBreak;
  let tieIndex: number | undefined;
  if (tied.length) {
    const [newResult, ...oldResults] = resolveInitiativeTies([checked, ...tied.map(({ row }) => ({
      ...checked, id: row.id,
    }))], roll);
    initiativeTieBreak = newResult.initiativeTieBreak;
    const ahead = oldResults.filter((row) => compareInitiativeParticipants(row, newResult) < 0).length;
    tieIndex = tied[ahead]?.index ?? tied[tied.length - 1].index + 1;
  }
  const firstLower = where.find(({ row }) =>
    !tied.some((entry) => entry.row.id === row.id) &&
    compareInitiativeParticipants(checked, row) < 0)?.index;
  const insert = Math.min(tieIndex ?? order.length, firstLower ?? order.length);
  order.splice(insert, 0, id);
  const afterCurrent = insert > order.indexOf(state.activeParticipantId);
  const { sceneOnly: _sceneOnly, seizeInitiativeUsed: _seized, ...participant } = entrant;
  // Delay stores an index, not just an actor ID. Keep the existing delay
  // attached to the same initiative slot after moving the newcomer in order.
  const delayedTurns = state.delayedTurnsByParticipant;
  const positions = new Map(order.map((id, index) => [id, index]));
  const reindexedDelays = delayedTurns && Object.fromEntries(
    Object.entries(delayedTurns).map(([id, delay]) => [id, {
      ...delay, initiativeIndex: positions.get(id) ?? delay.initiativeIndex,
    }]),
  );
  return {
    ...document, version: document.version + 1, updatedAt: new Date(),
    state: {
      ...state, initiativeOrder: order,
      ...(reindexedDelays ? { delayedTurnsByParticipant: reindexedDelays } : {}),
      participants: { ...state.participants, [id]: { ...participant, initiative: checked.initiative, initiativeTieBreak } },
      actionsByParticipant: { ...state.actionsByParticipant, [id]: !state.surpriseRound && afterCurrent
        ? { standard: 1, move: 1, free: 1 }
        : { standard: 0, move: 0, free: 0 } },
    },
  };
}

/** Leave the turn rotation without removing the map or session instance.
 * Keep the existing initiative slot and turn bookkeeping so re-entry cannot
 * reroll initiative, regain spent actions, or replay a completed turn. */
export function leaveTabletopCombat(
  document: EncounterDocument, command: Extract<TabletopCommand, { type: "leave-combat" }>,
): EncounterDocument {
  const state = document.state;
  if (document.version !== command.expectedVersion)
    throw new TabletopError(409, "A mesa mudou. Confira a ordem e tente novamente.");
  if (!state.started || !state.activeParticipantId || !document.session)
    throw new TabletopError(409, "Não há combate ativo nesta mesa.");
  assertEncounterMutationAllowed(state);
  const id = command.participantId;
  const participant = Object.hasOwn(state.participants, id) ? state.participants[id] : undefined;
  if (!participant?.position || participant.kind === "object" ||
      participant.sceneOnly || document.session.participants[id]?.kind !== "character" || !state.initiativeOrder.includes(id))
    throw new TabletopError(409, "Escolha um personagem com ficha posicionada e em combate.");
  if (state.activeParticipantId === id)
    throw new TabletopError(409, "Encerre o turno desta ficha antes de removê-la do combate.");
  if (state.pendingDisarmCounter?.round === state.round || participant.readiedAction ||
      state.delayedTurnsByParticipant?.[id]?.round === state.round ||
      Object.values(state.participants).some((row) => row.grabHold && (row.id === id || row.grabHold.targetId === id)))
    throw new TabletopError(409, "Resolva as ações pendentes antes de retirar a ficha do combate.");

  return {
    ...document, version: document.version + 1, updatedAt: new Date(),
    state: { ...state, participants: { ...state.participants, [id]: {
      ...participant, sceneOnly: true, combatWithdrawn: { round: state.round },
    } } },
  };
}

/** Remove the table from active play without rewriting its saved scene. */
export function removeTabletop(
  document: EncounterDocument, command: Extract<TabletopCommand, { type: "remove-table" }>,
): EncounterDocument {
  if (document.version !== command.expectedVersion)
    throw new TabletopError(409, "A mesa mudou. Confira os dados antes de excluir.");
  assertEncounterMutationAllowed(document.state);
  if (document.state.standaloneAdventure)
    throw new TabletopError(409, "Desvincule esta mesa da aventura antes de excluir.");
  return { ...document, status: "ended", version: document.version + 1, updatedAt: new Date() };
}

/** Return to free play without healing anyone, changing the scene, or rewinding
 * the timeline used by scheduled effects. Only initiative-local state expires. */
export function endTabletopCombat(
  document: EncounterDocument, command: Extract<TabletopCommand, { type: "end-combat" }>,
): EncounterDocument {
  const { state } = document;
  if (document.version !== command.expectedVersion)
    throw new TabletopError(409, "A mesa mudou. Confira o turno e tente novamente.");
  if (!state.started) throw new TabletopError(409, "Não há combate ativo nesta mesa.");
  assertEncounterMutationAllowed(state);
  if (state.pendingDisarmCounter?.round === state.round)
    throw new TabletopError(409, "Resolva a reação de Desarmar antes de encerrar o combate.");

  const participants = Object.fromEntries(Object.entries(state.participants).map(([id, participant]) => {
    const next = { ...participant };
    delete next.sceneOnly;
    delete next.combatWithdrawn;
    delete next.seizeInitiativeUsed;
    delete next.initiativeCheckSkipped;
    delete next.initiativeTieBreak;
    delete next.defending;
    delete next.readiedAction;
    delete next.aimManeuver;
    delete next.feintManeuver;
    delete next.powerAttackManeuver;
    return [id, next];
  }));
  const next: EncounterDocument["state"] = {
    ...state, participants, started: false, activeParticipantId: null, actionsByParticipant: {},
    combatRoundOffset: state.round,
  };
  delete next.surpriseRound;
  delete next.delayedTurnsByParticipant;
  delete next.completedTurnRoundByParticipant;
  delete next.reactionTriggersById;
  delete next.reactionDispatchesById;
  delete next.pendingDisarmCounter;
  delete next.redirectAttackWindow;
  delete next.defendedWeaponWindow;
  delete next.takedownWindow;
  delete next.moveBySequence;
  delete next.roundMovement;
  delete next.verifiedMovementByParticipant;
  delete next.setUpFeints;
  delete next.redirectTricks;
  let session = document.session;
  if (session) {
    session = reconcileSensoryDefenseWindows(next, session);
    for (const id of Object.keys(session.participants)) {
      session = expireIncomingAttackTradeoffStance(session, id);
      session = clearDeflectForIncomingTurn(session, id);
      session = expireRecoverDefenseOnIncomingTurn(session, id);
      const participant = session.participants[id];
      const temporaryModifiers = participant.temporaryModifiers.filter(({ source }) => source !== AID_SOURCE);
      const conditions = participant.conditions.filter(({ source }) => source !== "opening-surprise");
      if (temporaryModifiers.length !== participant.temporaryModifiers.length || conditions.length !== participant.conditions.length) {
        session = { ...session, participants: { ...session.participants, [id]: { ...participant, temporaryModifiers, conditions } } };
      }
    }
  }
  return { ...document, ...(session === undefined ? {} : { session }), state: next,
    version: document.version + 1, updatedAt: new Date() };
}
