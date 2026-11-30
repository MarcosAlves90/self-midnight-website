import { EFFECTS } from "@/lib/powers/effects";
import type { CharacterDocument } from "@/lib/types/character";
import { isEncounterDevicePowerAvailable } from "@/modules/asset-uses/domain/device-lifecycle";
import { consumeEncounterAction } from "@/modules/combat-actions/domain/consume-encounter-action";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { allocateVariablePool } from "@/modules/encounter-state/domain/variable-allocation-budget";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { readSceneControlProfile } from "@/modules/power-uses/domain/scene-control-profile";
import { setEnhancedTraitSources } from "@/modules/power-uses/domain/enhanced-trait-session";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import type { Power } from "@/modules/powers";
import type { SessionState } from "@/modules/session-state";
import { executeEnhancedTrait } from "./execute-enhanced-trait";

export type SceneVariableCommand = {
  type: "manage-scene-variable"; participantId: string; powerId: string; expectedVersion: number;
} & ({ operation: "configure"; choices: readonly string[] } | { operation: "maintain" | "end" });

const catalog = [
  { scope: "adaptação-motora", id: "FOR", name: "Força" },
  { scope: "adaptação-motora", id: "AGI", name: "Agilidade" },
  { scope: "adaptação-motora", id: "DES", name: "Destreza" },
  { scope: "adaptação-vital", id: "VIG", name: "Vigor" },
  { scope: "adaptação-mental", id: "INT", name: "Intelecto" },
  { scope: "adaptação-mental", id: "PRO", name: "Prontidão" },
  { scope: "adaptação-mental", id: "PRE", name: "Presença" },
] as const;

export const BASIC_VARIABLE_SCOPES = ["adaptação-motora", "adaptação-vital", "adaptação-mental"] as const;

export function listBasicVariableChoices(scope: string, rank: number) {
  if (!Number.isSafeInteger(rank) || rank < 1 || rank > Math.floor(Number.MAX_SAFE_INTEGER / 7)) return [];
  return catalog.filter((row) => row.scope === scope).flatMap((row) =>
    [1, 2, 3].filter((value) => value * 2 <= rank * 5).map((value) => ({
      id: row.id + ":" + value, traitId: row.id, rank: value, name: row.name + " +" + value,
      scope: row.scope, computedCost: value * 2, legalAtPowerLevel: true as const,
    })));
}

/** The referee chooses a named paid scope and the trusted catalog supplies
 * costs. The ordinary Enhanced Trait engine still checks the complete PL. */
export function executeSceneVariable(
  state: EncounterState, session: SessionState, version: number, command: SceneVariableCommand, character: CharacterDocument,
): { encounter: EncounterState; session: SessionState } {
  assertEncounterMutationAllowed(state);
  const { participantId, powerId, operation } = command;
  const actor = Object.hasOwn(state.participants, participantId) ? state.participants[participantId] : undefined;
  const row = session.participants[participantId];
  if (version !== command.expectedVersion || !Number.isSafeInteger(version) || version < 1 ||
      !state.started || state.activeParticipantId !== participantId || !actor || actor.kind === "object" ||
      actor.characterId !== character.id || getEncounterParticipantUserId(actor) !== character.userId || row?.kind !== "character")
    throw new Error("Variável exige a ficha vinculada no próprio turno.");
  const matches = character.powers.filter((power) => power.id === powerId);
  const bought = matches.length === 1 ? readSceneControlProfile(matches[0]) : undefined;
  if (bought?.kind !== "variable" || !BASIC_VARIABLE_SCOPES.some((scope) => scope === bought.scope) ||
      !isEncounterDevicePowerAvailable(state, session, participantId, powerId) ||
      hasSuppressedActivePower(state.nullifySuppressions, participantId, powerId))
    throw new Error("Escolha uma fonte de Variável disponível com um escopo aprovado.");
  const active = row.activeEnhancedTraits ?? [];
  const prior = active.find((source) => source.powerId === powerId);
  const execute = (encounter: EncounterState, current: SessionState, op: "activate" | "maintain" | "end", sheet: CharacterDocument) =>
    executeEnhancedTrait(encounter, current, version, { type: "manage-enhanced-trait", participantId,
      powerId, expectedVersion: version, operation: op }, sheet);
  if (operation === "end") return execute(state, session, "end", character);
  const menu = listBasicVariableChoices(bought.scope, bought.rank);
  const choices = operation === "configure" ? command.choices :
    prior?.additions.map(({ traitId, rank }) => traitId + ":" + rank) ?? [];
  if (!choices.length) throw new Error("Escolha pelo menos uma opção da configuração.");
  const plan = allocateVariablePool(bought.rank, bought.scope, menu, choices);
  const chosen = plan.ids.map((id) => menu.find((candidate) => candidate.id === id)!);
  if (new Set(chosen.map(({ traitId }) => traitId)).size !== chosen.length)
    throw new Error("Escolha apenas um aumento para cada habilidade.");
  if (operation === "configure" && row.variableConfiguredAt?.[powerId] === state.round)
    throw new Error("Variável só pode ser reconfigurado uma vez por turno.");
  const effectId = "caracteristica-aumentada";
  const allocation: Power = { id: powerId, name: matches[0].name, descriptors: [], modifiers: [],
    rank: chosen.reduce((sum, entry) => sum + entry.rank, 0), effects: EFFECTS.filter(({ id }) => id === effectId),
    effectOptions: { [effectId]: { ppCost: 2, selections: Object.fromEntries(chosen.map((entry) => [entry.traitId, entry.rank])) } },
  };
  // The effective power is a private application input, not a written sheet
  // or an arbitrary attacker-selected power definition.
  const projected = { ...character, powers: character.powers.map((power) => power.id === powerId ? allocation : power) };
  if (operation === "maintain") return execute(state, session, "maintain", projected);
  const paid = consumeEncounterAction(state, participantId, "standard", session, undefined, "physical").encounter;
  const withoutPrior = setEnhancedTraitSources(session, participantId, active.filter((source) => source !== prior));
  const result = execute(paid, withoutPrior, "activate", projected);
  const next = result.session.participants[participantId];
  return { encounter: result.encounter, session: { ...result.session, participants: { ...result.session.participants,
    [participantId]: { ...next, variableConfiguredAt: { ...next.variableConfiguredAt, [powerId]: state.round } },
  } } };
}
