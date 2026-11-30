import type { CharacterDocument } from "@/lib/types/character";
import { consumeEncounterAction } from "@/modules/combat-actions/domain/consume-encounter-action";
import { selectObservationOrigin } from "@/modules/encounter-state/domain/sensory-observation";
import { fitsBasicIllusionSize, getBasicIllusionMaintenanceAction } from "@/modules/encounter-state/domain/sensory-illusion";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import { availableSensoryProfiles } from "./execute-sensory-contact";
import type { SensoryEncounterCommand } from "./sensory-encounter-command";
import { reconcilePrivateSensoryEffects, type PrivateSensoryEffect } from "./sensory-scene-state";

type Encounter = EncounterDocument & { session: NonNullable<EncounterDocument["session"]> };

type Manage = Extract<SensoryEncounterCommand,
  { kind: "start-concealment" | "end-sensory-power" | "set-remote-origin" | "set-illusion" }>;

export function managePrivateSensoryEffect(
  current: Encounter, command: Manage, character: CharacterDocument, active: readonly PrivateSensoryEffect[],
): { state: EncounterDocument["state"]; effect: PrivateSensoryEffect | null } {
  assertEncounterMutationAllowed(current.state);
  const { actorId, powerId, kind } = command;
  if (current.status !== "active" || !current.state.started || current.version !== command.expectedVersion ||
      current.state.activeParticipantId !== actorId) throw new Error("Use este efeito no turno do titular.");
  const purchased = availableSensoryProfiles(current, actorId, character).find((row) => row.powerId === powerId);
  const live = reconcilePrivateSensoryEffects(current, active);
  const prior = live.find((row) => row.actorId === actorId && row.powerId === powerId);
  const spend = (amount: "free" | "standard") =>
    consumeEncounterAction(current.state, actorId, amount, current.session, undefined, "mental").encounter;
  if (kind === "end-sensory-power") {
    if (!prior) throw new Error("O efeito não está ativo.");
    return { state: spend("free"), effect: null };
  }
  if (!purchased) throw new Error("A ficha não tem este poder sensorial disponível.");
  const base = { actorId, powerId, rank: purchased.rank, maintainedRound: current.state.round };
  if (kind === "start-concealment" && purchased.effect === "camuflagem") {
    if (prior?.kind === "concealment" && prior.maintainedRound === base.maintainedRound &&
        JSON.stringify(prior.concealment) === JSON.stringify(purchased.concealment) && prior.rank === base.rank)
      return { state: current.state, effect: prior };
    return { state: spend("free"), effect: { ...base, kind: "concealment", concealment: purchased.concealment } };
  }
  if (kind === "set-remote-origin" && purchased.effect === "sentido-remoto") {
    if (live.some((row) => row.actorId === actorId && row.kind === "remote" && row.powerId !== powerId))
      throw new Error("Encerre o outro Sentido Remoto antes de deslocar seus sentidos.");
    const origin = selectObservationOrigin(current.state.participants[actorId]?.position, purchased.senseType, {
      rank: purchased.rank, types: [purchased.senseType], origin: command.origin,
    });
    if (!origin) throw new Error("Escolha um ponto válido dentro do alcance de Sentido Remoto.");
    if (prior?.kind === "remote" && prior.maintainedRound === base.maintainedRound &&
        prior.origin.x === origin.x && prior.origin.y === origin.y && prior.type === purchased.senseType && prior.rank === base.rank)
      return { state: current.state, effect: prior };
    return { state: spend("free"), effect: { ...base, kind: "remote", type: purchased.senseType, origin } };
  }
  if (kind === "set-illusion" && purchased.effect === "ilusao") {
    if (!fitsBasicIllusionSize(purchased.rank, command.volumeRank))
      throw new Error("O volume escolhido excede a graduação de Ilusão.");
    const same = prior?.kind === "illusion" && prior.volumeRank === command.volumeRank &&
      prior.shape === command.shape && prior.type === purchased.senseType && prior.rank === base.rank;
    if (same && prior.maintainedRound === base.maintainedRound) return { state: current.state, effect: prior };
    const use = same ? getBasicIllusionMaintenanceAction(command.shape) : "standard";
    return { state: spend(use), effect: {
      ...base, kind: "illusion", edition: same ? prior.edition : current.version + 1, type: purchased.senseType, shape: command.shape, volumeRank: command.volumeRank,
    } };
  }
  throw new Error("A ação não corresponde ao poder comprado.");
}
