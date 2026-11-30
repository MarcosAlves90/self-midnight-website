import { executeUltimateEffort } from "./execute-ultimate-effort";
import { executeExtraordinaryPair, type ExtraordinaryPair } from "@/modules/extra-effort-uses/domain/execute-extraordinary-pair";
import type { CharacterDocument } from "@/lib/types/character";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import type { SessionState } from "@/modules/session-state";
import { executeBeginnersLuck, executeInspire } from "./execute-fortune-scene";
import { FORTUNE_ADVANTAGES, getBeginnersLuckTemporaryRanks, getPurchasedUltimateEffortFocuses, parseUltimateEffortFocus, type UltimateEffortFocus } from "@/modules/advantages/domain/fortune-advantage-profile";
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
  | { type: "ultimate-effort"; check: Parameters<typeof executeUltimateEffort>[4] }
  | { type: "extraordinary-effort"; benefits: ExtraordinaryPair }
) | { type: "end-fortune-scene"; expectedVersion: number };

export interface FortuneOptions {
  actorId: string;
  expectedVersion: number;
  beginnersLuckSkills: readonly { id: string; label: string }[];
  inspire: boolean;
  leadership: boolean;
  ultimateEffort: readonly { focus: UltimateEffortFocus; label: string }[];
  extraordinaryEffort: boolean;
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
    case "ultimate-effort": {
      if (Object.keys(data).length !== 4 || !Object.hasOwn(data, "check") ||
        !data.check || typeof data.check !== "object" || Array.isArray(data.check)) break;
      const candidate = data.check as Record<string, unknown>;
      if (!Object.hasOwn(candidate, "focus")) break;
      const focus = parseUltimateEffortFocus(candidate.focus);
      if (!focus) break;
      if (focus.kind === "aim" && Object.keys(candidate).length === 1) return { ...base, type, check: { focus } };
      const difficulty = candidate.difficulty;
      if (focus.kind !== "aim" && Object.keys(candidate).length === 2 && Object.hasOwn(candidate, "difficulty") &&
        typeof difficulty === "number" && Number.isSafeInteger(difficulty) && difficulty >= 1 && difficulty <= 100)
        return { ...base, type, check: { focus, difficulty } };
      break;
    }
    case "extraordinary-effort": {
      if (!Object.hasOwn(data, "benefits") || Object.keys(data).length !== 4 ||
        !Array.isArray(data.benefits) || data.benefits.length !== 2) break;
      const [first, second] = data.benefits;
      if ((first !== "action" && first !== "bonus") || (second !== "action" && second !== "bonus")) break;
      return { ...base, type, benefits: [first, second] };
    }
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
  if ((command.type !== "beginners-luck" && command.type !== "extraordinary-effort") ||
    !Object.hasOwn(state.participants, command.actorId)) return false;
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
    case "ultimate-effort":
      return { encounter, session: executeUltimateEffort(encounter, session, command.actorId, sheet, command.check) };
    case "extraordinary-effort":
      return executeExtraordinaryPair(encounter, session, command.actorId, sheet.advantages, command.benefits);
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
  const defenses = { esquiva: "Esquiva", aparar: "Aparar", fortitude: "Fortitude", resistencia: "Resistência", vontade: "Vontade" };
  const aim = participant.aimManeuver;
  const ultimateEffort = isGm ? getPurchasedUltimateEffortFocuses(sheet.advantages).flatMap<{ focus: UltimateEffortFocus; label: string }>((focus) => {
    if (focus.kind === "aim") return isOwnTurn && aim?.maintainedRound === state.round && aim.startedRound < state.round
      ? [{ focus, label: "Próximo Dano direto após Mirar" }] : [];
    const label = focus.kind === "resistance" ? "Resistir com " + defenses[focus.defense]
      : sheet.skills.find((entry) => entry.id === focus.skillId && !entry.isTemplate)?.name;
    return label ? [{ focus, label }] : [];
  }) : [];
  return {
    actorId, expectedVersion: version,
    beginnersLuckSkills: has(FORTUNE_ADVANTAGES.beginnersLuck) ? sheet.skills
      .filter((item) => item.isTemplate !== true && getBeginnersLuckTemporaryRanks(item.value ?? 0) > 0 &&
        getBeginnersLuckSceneRanks(session, actorId, item.id) === 0)
      .map((item) => ({ id: item.id, label: item.name })) : [],
    inspire: isOwnTurn && has(FORTUNE_ADVANTAGES.inspire) &&
      !session.fortuneScene?.inspirations?.some((entry) => entry.actorId === actorId),
    leadership: isOwnTurn && has(FORTUNE_ADVANTAGES.leadership),
    ultimateEffort,
    extraordinaryEffort: state.activeParticipantId === actorId && has(FORTUNE_ADVANTAGES.extraordinaryEffort) &&
      session.participants[actorId]?.extraEffort.usedTurnKey !== `${state.round}:${actorId}`,

  };
}
