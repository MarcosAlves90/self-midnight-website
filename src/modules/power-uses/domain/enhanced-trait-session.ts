import { isSessionDevicePowerAvailable } from "../../asset-uses/domain/device-lifecycle";
import type { SessionState } from "../../session-state/domain/types";
import type { EnhancedTraitKind, EnhancedTraitSource } from "./enhanced-trait-profile";
import { isSupportedEnhancedTrait } from "./enhanced-trait-profile";
import { protectionCanTakeFreeAction } from "./maintained-protection";
import { hasSuppressedActivePower, type NullifySuppression } from "./nullify-suppression-ledger";

export interface ActiveEnhancedTraitSource extends EnhancedTraitSource {
  maintainedRound: number;
}

const price = { ability: 2, defense: 1, skill: 0.5, mixed: 0 } as const;

export function cloneEnhancedTraitSources(
  sources: readonly ActiveEnhancedTraitSource[] | undefined,
): readonly ActiveEnhancedTraitSource[] | undefined {
  if (sources === undefined) return undefined;
  if (!Array.isArray(sources) || sources.length > 16) throw new Error("Registros de Característica Aumentada inválidos.");
  const powers = new Set<string>();
  const traits = new Set<string>();
  return sources.map((source) => {
    if (!source || typeof source !== "object" || Array.isArray(source) ||
        Object.keys(source).length !== 5 ||
        !["powerId", "kind", "pointsPerRank", "maintainedRound", "additions"].every((key) => Object.hasOwn(source, key)) ||
        typeof source.powerId !== "string" || !source.powerId.trim() || source.powerId.length > 200 ||
        !Object.hasOwn(price, source.kind) || source.pointsPerRank !== price[source.kind as EnhancedTraitSource["kind"]] ||
        !Number.isSafeInteger(source.maintainedRound) || source.maintainedRound < 1 ||
        powers.has(source.powerId) || !Array.isArray(source.additions) || !source.additions.length || source.additions.length > (source.kind === "mixed" ? 24 : 20))
      throw new Error("Registro de Característica Aumentada inválido.");
    powers.add(source.powerId);
    return {
      powerId: source.powerId, kind: source.kind, pointsPerRank: source.pointsPerRank, maintainedRound: source.maintainedRound,
      additions: source.additions.map((entry: EnhancedTraitSource["additions"][number]) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry) ||
            !Object.hasOwn(entry, "traitId") || !Object.hasOwn(entry, "rank") ||
            !Number.isSafeInteger(entry.rank) || entry.rank === 0) throw new Error("Alteração de característica inválida.");
        const mixed = source.kind === "mixed";
        const kind = source.kind === "mixed" ? entry.kind : source.kind;
        if (!kind || Object.keys(entry).length !== (mixed ? 3 : 2) ||
            !isSupportedEnhancedTrait(kind, entry.traitId) ||
            (mixed ? Math.abs(entry.rank) > 20 : entry.rank < 1) ||
            traits.has(kind + ":" + entry.traitId)) throw new Error("Traço alterado inválido ou sobreposto.");
        traits.add(kind + ":" + entry.traitId);
        return { traitId: entry.traitId, rank: entry.rank, ...(mixed ? { kind } : {}) };
      }),
    };
  });
}

export function canSustainEnhancedTrait(
  session: SessionState, actorId: string, powerId: string, suppressions?: readonly NullifySuppression[],
) {
  return isSessionDevicePowerAvailable(session, actorId, powerId) &&
    !hasSuppressedActivePower(suppressions, actorId, powerId) &&
    protectionCanTakeFreeAction(session, actorId);
}

export function getEnhancedTraitRank(
  session: SessionState | undefined, actorId: string | undefined, kind: EnhancedTraitKind, traitId: string,
): number {
  const actor = session && actorId && Object.hasOwn(session.participants, actorId) ? session.participants[actorId] : undefined;
  if (!session || !actorId || actor?.kind !== "character") return 0;
  for (const source of actor.activeEnhancedTraits ?? []) {
    if (!canSustainEnhancedTrait(session, actorId, source.powerId)) continue;
    const addition = source.additions.find((entry) =>
      (source.kind === "mixed" ? entry.kind : source.kind) === kind && entry.traitId === traitId);
    if (addition && isSupportedEnhancedTrait(kind, traitId) && Number.isSafeInteger(addition.rank))
      return addition.rank;
  }
  return 0;
}

export function setEnhancedTraitSources(
  session: SessionState, actorId: string, sources: readonly ActiveEnhancedTraitSource[],
): SessionState {
  const original = Object.hasOwn(session.participants, actorId) ? session.participants[actorId] : undefined;
  if (!original || original.kind !== "character") throw new Error("O aumento exige uma ficha em combate.");
  if (!original.activeEnhancedTraits?.length && sources.length === 0) return session;
  const actor = { ...original };
  if (sources.length > 0) actor.activeEnhancedTraits = cloneEnhancedTraitSources(sources);
  else delete actor.activeEnhancedTraits;
  return { ...session, participants: { ...session.participants, [actorId]: actor } };
}

export function reconcileSessionEnhancedTraits(
  session: SessionState, options: {
    currentRound: number;
    completedOwnTurn?: { participantId: string; round: number };
    completedTurnRounds?: Readonly<Record<string, number>>;
    suppressions?: readonly NullifySuppression[];
  },
): SessionState {
  let next = session;
  for (const [actorId, row] of Object.entries(session.participants)) {
    if (row.kind !== "character" || !row.activeEnhancedTraits?.length) continue;
    const keep = row.activeEnhancedTraits.filter((source) => {
      const completedRound = Math.max(options.completedTurnRounds?.[actorId] ?? 0,
        options.completedOwnTurn?.participantId === actorId ? options.completedOwnTurn.round : 0);
      return Number.isSafeInteger(source.maintainedRound) && source.maintainedRound > 0 &&
        options.currentRound >= source.maintainedRound && options.currentRound <= source.maintainedRound + 1 &&
        completedRound <= source.maintainedRound &&
        canSustainEnhancedTrait(session, actorId, source.powerId, options.suppressions);
    });
    if (keep.length !== row.activeEnhancedTraits.length) next = setEnhancedTraitSources(next, actorId, keep);
  }
  return next;
}
