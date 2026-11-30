import type { CharacterDocument } from "@/lib/types/character";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import type { SessionState } from "@/modules/session-state";
import { executeBeginnersLuck, executeInspire } from "./execute-fortune-scene";
import { FORTUNE_ADVANTAGES, getBeginnersLuckTemporaryRanks } from "@/modules/advantages/domain/fortune-advantage-profile";
import { clearFortuneScene, getBeginnersLuckSceneRanks } from "@/modules/session-state/domain/fortune-scene";
import { executeLeadership } from "./execute-leadership";

interface BaseCommand {
  actorId: string;
  expectedVersion: number;
}

export type FortuneCommand = BaseCommand & (
  | { type: "beginners-luck"; skillId: string }
  | { type: "inspire"; allyIds: readonly string[] }
  | { type: "leadership"; allyId: string; conditionInstanceId: string }
) | { type: "end-fortune-scene"; expectedVersion: number };

export interface FortuneOptions {
  actorId: string;
  expectedVersion: number;
  beginnersLuckSkills: readonly { id: string; label: string }[];
  inspire: boolean;
  leadership: boolean;
}

export function parseFortuneCommand(raw: unknown): FortuneCommand {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Comando de vantagem inválido.");
  }
  const data = raw as Record<string, unknown>;
  const value = (key: string) => {
    if (!Object.hasOwn(data, key) || typeof data[key] !== "string") throw new Error("Campo de vantagem inválido: " + key);
    const field = data[key] as string;
    if (field.length < 1 || field.length > 250 || field.trim() !== field) throw new Error("Campo de vantagem inválido: " + key);
    return field;
  };
  const version = data.expectedVersion;
  if (!Object.hasOwn(data, "expectedVersion") || typeof version !== "number" ||
    !Number.isSafeInteger(version) || version < 1) throw new Error("Versão do encontro inválida.");
  const type = value("type");
  if (type === "end-fortune-scene" && Object.keys(data).length === 2)
    return { type, expectedVersion: version };
  const base = { actorId: value("actorId"), expectedVersion: version };
  switch (type) {
    case "beginners-luck":
      if (Object.keys(data).length !== 4) break;
      return { ...base, type, skillId: value("skillId") };
    case "leadership":
      if (Object.keys(data).length !== 5) break;
      return { ...base, type, allyId: value("allyId"), conditionInstanceId: value("conditionInstanceId") };
    case "inspire": {
      if (Object.keys(data).length !== 4 || !Object.hasOwn(data, "allyIds") ||
        !Array.isArray(data.allyIds) || data.allyIds.length < 1 || data.allyIds.length > 150 ||
        data.allyIds.some((id) => typeof id !== "string" || id.length < 1 || id.length > 250 || id.trim() !== id)
      ) break;
      return { ...base, type, allyIds: [...data.allyIds] as readonly string[] };
    }
  }
  throw new Error("Comando de vantagem inválido.");
}

export function canExecuteFortuneCommand(
  state: EncounterState, command: FortuneCommand, userId: string, isEncounterGm: boolean,
): boolean {
  if (isEncounterGm) return true;
  if (command.type !== "beginners-luck" || !Object.hasOwn(state.participants, command.actorId)) return false;
  return getEncounterParticipantUserId(state.participants[command.actorId]) === userId;
}

export function applyFortuneCommand(
  encounter: EncounterState, session: SessionState, command: FortuneCommand, sheet?: CharacterDocument,
): { encounter: EncounterState; session: SessionState } {
  if (command.type === "end-fortune-scene") {
    if (!encounter.started || !session.fortuneScene) throw new Error("Não há efeitos de Fortuna para encerrar.");
    return { encounter, session: clearFortuneScene(session) };
  }
  const participant = Object.hasOwn(encounter.participants, command.actorId)
    ? encounter.participants[command.actorId] : undefined;
  if (!encounter.started || !sheet || !participant?.characterId || participant.characterId !== sheet.id ||
    sheet.userId !== getEncounterParticipantUserId(participant)
  ) throw new Error("O encontro precisa estar em andamento e o autor precisa ter uma ficha vinculada.");
  switch (command.type) {
    case "beginners-luck":
      return { encounter, session: executeBeginnersLuck(session, command.actorId, command.skillId, sheet.skills, sheet.advantages) };
    case "inspire":
      return executeInspire(encounter, session, command.actorId, command.allyIds, sheet.advantages);
    case "leadership":
      return executeLeadership(encounter, session, command, {
        actorAdvantages: sheet.advantages, alliedInteractionConfirmed: true,
      });
  }
}

export function canLoadFortuneOptions(state: EncounterState, actorId: string, uid: string, isGm: boolean): boolean {
  return canExecuteFortuneCommand(state, { type: "beginners-luck", actorId, expectedVersion: 1, skillId: "candidate" }, uid, isGm);
}

export function projectFortuneOptions(
  state: EncounterState, session: SessionState, version: number, actorId: string, sheet: CharacterDocument, isGm: boolean,
): FortuneOptions {
  const participant = Object.hasOwn(state.participants, actorId) ? state.participants[actorId] : undefined;
  if (!participant?.characterId || participant.characterId !== sheet.id || sheet.userId !== getEncounterParticipantUserId(participant))
    throw new Error("Ficha vinculada não encontrada.");
  const has = (id: string) => sheet.advantages.some((item) => item.advantageId === id && item.ranks > 0);
  const isOwnTurn = isGm && state.activeParticipantId === actorId;
  return {
    actorId, expectedVersion: version,
    beginnersLuckSkills: has(FORTUNE_ADVANTAGES.beginnersLuck) ? sheet.skills
      .filter((item) => item.isTemplate !== true && getBeginnersLuckTemporaryRanks(item.value ?? 0) > 0 &&
        getBeginnersLuckSceneRanks(session, actorId, item.id) === 0)
      .map((item) => ({ id: item.id, label: item.name })) : [],
    inspire: isOwnTurn && has(FORTUNE_ADVANTAGES.inspire) &&
      !session.fortuneScene?.inspirations?.some((entry) => entry.actorId === actorId),
    leadership: isOwnTurn && has(FORTUNE_ADVANTAGES.leadership),
  };
}
