import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import { stageTakedownAfterDamage, type TakedownContinuation } from "@/modules/encounter-state/domain/takedown";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { projectEncounterGrabMovement, findEncounterGrabHold } from "@/modules/encounter-state/domain/grab-maneuver";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { getEncounterParticipantUserId } from "@/modules/encounter-state/domain/participant-identity";
import type { CharacterDocument } from "@/lib/types/character";
import type {
  EncounterPosition,
  EncounterState,
} from "@/modules/encounter-state/domain/types";
import { isValidEncounterPosition } from "@/modules/encounter-state/domain/area-geometry";
import {
  getSessionActionRestriction,
  isParalyzedCondition,
  type SessionState,
} from "@/modules/session-state";
import type { D20Roller } from "@/modules/check-resolution";
import {
  getDamageResistanceRank,
  getTargetImpervious,
  resolvePowerDamageResistance,
  type PowerAttackWithDamageResistanceRequest,
} from "@/modules/power-uses/domain/execute-power-attack-damage-resistance";
import { countModifierApplications } from "@/modules/powers/domain/modifier-applications";
import type { EncounterDamageAttackSummary } from "./execute-character-damage-attack";

export interface InterposeAlly {
  interposerId: string;
  allyId: string;
  /** GM-adjudicated distance of one normal movement on this map, in feet. */
  movementFeet: number;
}

export interface DirectAttackInterposeContext {
  id: string;
  eligibleIds: readonly string[];
}

interface InterposeContinuations {
  takedown?: TakedownContinuation;
  /** A thrown scene token is released at the attack and placed at the actual target after settlement. */
  projectileId?: string;
}

export interface InterposeWindow {
  id: string;
  round: number;
  eligibleIds: readonly string[];
  hit: EncounterDamageAttackSummary;
  use: PowerAttackWithDamageResistanceRequest["use"];
  continuations?: InterposeContinuations;
}

export type InterposeCommand =
  | {
      command: "configure";
      version: number;
      interposerId: string;
      allyId: string;
      movementFeet: number | null;
    }
  | {
      command: "claim";
      version: number;
      windowId: string;
      interposerId: string;
    }
  | { command: "finish"; version: number; windowId: string };

export function parseInterposeCommand(raw: unknown): InterposeCommand {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    throw new Error("Comando de Interposição inválido.");
  const data = raw as Record<string, unknown>;
  const version = data.version;
  if (
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 1
  )
    throw new Error("Versão do encontro inválida.");
  const text = (key: string) => {
    const value = data[key];
    if (typeof value !== "string" || value.trim() === "" || value.length > 250)
      throw new Error("Identificador de Interposição inválido.");
    return value;
  };
  const only = (...fields: string[]) => {
    if (
      Object.keys(data).length !== fields.length + 2 ||
      Object.keys(data).some(
        (key) => !["command", "version", ...fields].includes(key),
      )
    ) {
      throw new Error("Campos de Interposição inválidos.");
    }
  };
  if (data.command === "configure") {
    only("interposerId", "allyId", "movementFeet");
    const distance = data.movementFeet;
    if (
      distance !== null &&
      (typeof distance !== "number" ||
        !Number.isSafeInteger(distance) ||
        distance < 1)
    )
      throw new Error("Deslocamento normal inválido.");
    return {
      command: "configure",
      version,
      interposerId: text("interposerId"),
      allyId: text("allyId"),
      movementFeet: distance,
    };
  }
  if (data.command === "claim") {
    only("windowId", "interposerId");
    return {
      command: "claim",
      version,
      windowId: text("windowId"),
      interposerId: text("interposerId"),
    };
  }
  if (data.command === "finish") {
    only("windowId");
    return { command: "finish", version, windowId: text("windowId") };
  }
  throw new Error("Comando de Interposição inválido.");
}

export function hasInterpose(character: CharacterDocument): boolean {
  return character.advantages.some(
    (advantage) => advantage.advantageId === "interpor" && advantage.ranks > 0,
  );
}

export function authorizeInterposeCommand(
  state: EncounterState,
  command: InterposeCommand,
  uid: string,
  gm: boolean,
): void {
  if (command.command !== "claim") {
    if (!gm)
      throw new Error(
        "Somente o mestre pode confirmar aliados ou concluir a janela.",
      );
    return;
  }
  const participant = state.participants[command.interposerId];
  if (
    !participant?.characterId ||
    getEncounterParticipantUserId(participant) !== uid
  ) {
    throw new Error("Somente o dono da ficha pode declarar Interposição.");
  }
}

export function configureInterpose(
  state: EncounterState,
  command: Extract<InterposeCommand, { command: "configure" }>,
): EncounterState {
  assertEncounterMutationAllowed(state);
  if (
    command.interposerId === command.allyId ||
    !state.participants[command.interposerId]?.characterId ||
    !state.participants[command.allyId]?.characterId
  ) {
    throw new Error(
      "Interposição requer dois personagens diferentes no encontro.",
    );
  }
  const pairs = (state.interposeAllies ?? []).filter(
    (pair) =>
      pair.interposerId !== command.interposerId ||
      pair.allyId !== command.allyId,
  );
  if (command.movementFeet !== null)
    pairs.push({
      interposerId: command.interposerId,
      allyId: command.allyId,
      movementFeet: command.movementFeet,
    });
  return { ...state, interposeAllies: pairs };
}

function distanceSquared(a: EncounterPosition, b: EncounterPosition): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

function landing(
  state: EncounterState,
  session: SessionState,
  attackerId: string,
  pair: InterposeAlly,
): EncounterPosition | undefined {
  const { interposerId, allyId, movementFeet } = pair;
  if (
    (state.surpriseRound && !state.surpriseRound.actingIds.includes(interposerId)) ||
    attackerId === interposerId ||
    interposerId === allyId ||
    state.interposeUsedRound?.[interposerId] === state.round
  )
    return;
  const registered = session.participants[interposerId];
  if (
    !registered ||
    registered.kind !== "character" ||
    getSessionActionRestriction(session, interposerId) === "stunned" ||
    projectEncounterGrabMovement(state, session, interposerId) === "immobile" ||
    findEncounterGrabHold(state, interposerId) !== undefined ||
    registered.conditions.some((condition) =>
      isParalyzedCondition(condition.conditionId),
    )
  )
    return;
  const participant = state.participants[interposerId];
  // A vehicle transfer is not an on-foot reaction; do not detach passengers or pilots here.
  if (participant?.vehicleAssetId || participant?.ridingVehicleParticipantId)
    return;
  const from = participant?.position;
  const attacker = state.participants[attackerId]?.position;
  const ally = state.participants[allyId]?.position;
  if (
    !isValidEncounterPosition(from) ||
    !isValidEncounterPosition(attacker) ||
    !isValidEncounterPosition(ally)
  )
    return;
  const movementSquared = movementFeet ** 2;
  if (distanceSquared(from, ally) > movementSquared) return;
  const dx = ally.x - attacker.x,
    dy = ally.y - attacker.y;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  if (steps < 2 || !Number.isSafeInteger(steps)) return;
  // Project onto the line of attack, then snap to its nearest interior map cell.
  const projection =
    ((from.x - attacker.x) * dx + (from.y - attacker.y) * dy) /
    (dx * dx + dy * dy);
  const index = Math.min(
    steps - 1,
    Math.max(1, Math.round(projection * steps)),
  );
  const point = {
    x: Math.round(attacker.x + (dx * index) / steps),
    y: Math.round(attacker.y + (dy * index) / steps),
  };
  if (
    !isValidEncounterPosition(point) ||
    distanceSquared(point, from) > movementSquared
  )
    return;
  return point;
}

export function listConfiguredInterposers(
  state: EncounterState,
  targetId: string,
): readonly string[] {
  return (state.interposeAllies ?? [])
    .filter((pair) => pair.allyId === targetId)
    .map((pair) => pair.interposerId);
}

export function listInterposeCandidates(
  state: EncounterState,
  session: SessionState,
  attackerId: string,
  targetId: string,
): readonly string[] {
  return (state.interposeAllies ?? []).flatMap((pair) =>
    pair.allyId === targetId && landing(state, session, attackerId, pair)
      ? [pair.interposerId]
      : [],
  );
}

/** Resolve only GM-configured allies whose actual linked sheet has Interpose.
 * Positional/round availability is checked on the final attack position. */
export async function resolveConfiguredInterposerIds(
  state: EncounterState, targetId: string,
  load: (id: string) => Promise<CharacterDocument | undefined>,
): Promise<readonly string[]> {
  const ids = [...new Set(listConfiguredInterposers(state, targetId))];
  const checked = await Promise.all(ids.map(async (id) => {
    const member = Object.hasOwn(state.participants, id) ? state.participants[id] : undefined;
    if (!member?.characterId || member.kind === "object") return undefined;
    const character = await load(id);
    return character && character.id === member.characterId &&
      character.userId === getEncounterParticipantUserId(member) &&
      hasInterpose(character) ? id : undefined;
  }));
  return checked.filter((id): id is string => id !== undefined);
}

export function openInterposeWindow(
  state: EncounterState,
  id: string,
  hit: EncounterDamageAttackSummary,
  use: InterposeWindow["use"],
  eligibleIds: readonly string[],
  continuations?: InterposeContinuations,
): EncounterState {
  if (
    state.interposeWindow ||
    hit.outcome !== "hit" ||
    eligibleIds.length === 0
  )
    throw new Error("Janela de Interposição indisponível.");
  // Persist only the context required by the saving throw, never the full
  // alternate arrays or unrelated effect options from the attacker's sheet.
  const resistanceUse: InterposeWindow["use"] = {
    ...use,
    modifiers: [],
    power: {
      id: use.power.id,
      name: use.power.name,
      rank: hit.effectiveDamageRank!,
      effects: [],
      descriptors: getEffectDescriptors(use.power, use.rule.effectId),
      modifiers: use.power.modifiers.filter((modifier) =>
        ["penetrante", "incuravel"].includes(modifier.modifierId),
      ),
    },
  };
  return {
    ...state,
    interposeWindow: {
      id,
      round: state.round,
      hit,
      use: resistanceUse,
      eligibleIds,
      ...(continuations === undefined ? {} : { continuations }),
    },
  };
}

export function getInterposeResolutionTarget(
  state: EncounterState,
  session: SessionState,
  command: Extract<InterposeCommand, { command: "claim" | "finish" }>,
) {
  const window = state.interposeWindow;
  if (
    !window ||
    window.id !== command.windowId ||
    window.round !== state.round ||
    state.activeParticipantId !== window.hit.actorId
  ) {
    throw new Error("A janela de Interposição não está mais aberta.");
  }
  if (command.command === "finish")
    return { window, targetId: window.hit.targetId };
  const pair = state.interposeAllies?.find(
    (item) =>
      item.interposerId === command.interposerId &&
      item.allyId === window.hit.targetId,
  );
  const destination =
    pair &&
    window.eligibleIds.includes(command.interposerId) &&
    landing(state, session, window.hit.actorId, pair);
  if (!destination)
    throw new Error("Este personagem não pode se interpor neste ataque.");
  return { window, targetId: command.interposerId, destination };
}

export function finishInterposeWindow(
  state: EncounterState,
  session: SessionState,
  command: Extract<InterposeCommand, { command: "claim" | "finish" }>,
  character: CharacterDocument,
  rollD20?: D20Roller,
) {
  const { window, targetId, destination } = getInterposeResolutionTarget(
    state,
    session,
    command,
  );
  if (command.command === "claim" && !hasInterpose(character))
    throw new Error("A ficha não possui Interposição.");
  const participant = state.participants[targetId];
  if (!participant || !session.participants[targetId])
    throw new Error("Alvo do ataque pendente indisponível.");
  let encounter = { ...state };
  delete encounter.interposeWindow;
  if (destination) {
    // Use the same position path as ordinary movement so decisions tied to
    // the previous coordinates are discarded before this claim is persisted.
    encounter = applyEncounterEvent(encounter, {
      type: "set-position",
      participantId: targetId,
      position: destination,
    }, session).state;
    encounter.interposeUsedRound = {
      ...state.interposeUsedRound,
      [targetId]: state.round,
    };
  }
  const rank = getDamageResistanceRank(
    window.hit.effectiveDamageRank!,
    getTargetImpervious(character, session, targetId),
    countModifierApplications(
      window.use.power.modifiers,
      window.hit.effectId,
      "penetrante",
    ),
  );
  const result =
    rank === null
      ? null
      : resolvePowerDamageResistance({
          encounter,
          session,
          request: {
            use: { ...window.use, targetId },
            resistanceModifiers: [],
            targetCharacter: character,
          },
          rank,
          criticalHit: window.hit.criticalHit,
          criticalEffect: "increased-effect",
          activeParticipantId: state.activeParticipantId,
          rollD20,
        });
  const nextSession = result?.session ?? session;
  let next = result?.encounter ?? encounter;
  const continuation = window.continuations;
  if (continuation?.projectileId) {
    const item = next.participants[continuation.projectileId];
    const target = next.participants[targetId]?.position;
    if (item?.kind === "object" && !item.heldByParticipantId && isValidEncounterPosition(target)) {
      next = applyEncounterEvent(next, { type: "set-position", participantId: item.id, position: target }, nextSession).state;
    }
  }
  if (continuation?.takedown) {
    next = stageTakedownAfterDamage(next, session, nextSession, continuation.takedown, targetId, command.version + 1);
  }
  return {
    encounter: next,
    session: nextSession,
    targetId,
    originalTargetId: window.hit.targetId,
    attackTotal: window.hit.attackTotal,
    criticalHit: window.hit.criticalHit,
  };
}
