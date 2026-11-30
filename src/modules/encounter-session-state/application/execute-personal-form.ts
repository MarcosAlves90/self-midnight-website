import type { CharacterDocument } from "@/lib/types/character";
import { consumeEncounterAction } from "@/modules/combat-actions/domain/consume-encounter-action";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import { readBasicPersonalFormSource } from "@/modules/power-uses/domain/personal-form-profile";
import { canSustainPersonalForm, reconcileSessionPersonalForms, setPersonalForm } from "@/modules/power-uses/domain/personal-form-session";
import type { SessionState } from "@/modules/session-state";

export interface PersonalFormCommand {
  type: "manage-personal-form";
  participantId: string;
  powerId: string;
  operation: "activate" | "maintain" | "end";
  expectedVersion: number;
}

export function executePersonalForm(
  encounter: EncounterState, session: SessionState, version: number,
  command: PersonalFormCommand, character: CharacterDocument,
): { encounter: EncounterState; session: SessionState } {
  assertEncounterMutationAllowed(encounter);
  const { participantId: id, powerId, operation } = command;
  if (version !== command.expectedVersion || !Number.isSafeInteger(version) || version < 1)
    throw new Error("O encontro mudou. Confira a forma novamente.");
  const actor = Object.hasOwn(encounter.participants, id) ? encounter.participants[id] : undefined;
  if (!encounter.started || encounter.activeParticipantId !== id || !actor || actor.kind === "object" ||
      actor.characterId !== character.id || getEncounterParticipantUserId(actor) !== character.userId ||
      session.participants[id]?.kind !== "character")
    throw new Error("A forma exige a ficha vinculada e o próprio turno.");
  const current = reconcileSessionPersonalForms(session, { currentRound: encounter.round, suppressions: encounter.nullifySuppressions });
  const row = current.participants[id];
  const active = row.activePersonalForm;
  const spend = (next: SessionState) => ({
    encounter: consumeEncounterAction(encounter, id, "free", current, undefined, "physical").encounter,
    session: next,
  });
  const assertSwitch = () => {
    if (row.lastInsubstantialSwitchRound === encounter.round)
      throw new Error("Intangibilidade muda de forma apenas uma vez por rodada.");
  };
  if (operation === "end") {
    if (!active || active.powerId !== powerId) throw new Error("Esta forma não está ativa.");
    if (active.effectId === "intangibilidade") assertSwitch();
    return spend(setPersonalForm(current, id, undefined, active.effectId === "intangibilidade" ? encounter.round : undefined));
  }
  if (operation !== "activate" && operation !== "maintain") throw new Error("Operação de forma inválida.");
  const power = character.powers.find((entry) => entry.id === powerId);
  const source = power ? readBasicPersonalFormSource(power) : undefined;
  if (!source || !canSustainPersonalForm(current, id, powerId, encounter.nullifySuppressions))
    throw new Error("A forma não tem uma fonte verificável disponível.");
  if (operation === "activate") {
    if (active) throw new Error("Encerre a forma ativa antes de assumir outra.");
    if (source.effectId === "intangibilidade") assertSwitch();
  } else {
    if (!active || active.powerId !== powerId || active.effectId !== source.effectId || active.rank !== source.rank ||
        (active.effectId === "morfar" && source.effectId === "morfar" && active.alternateAppearance !== source.alternateAppearance))
      throw new Error("A forma ativa mudou ou não foi mantida.");
    if (active.maintainedRound === encounter.round) return { encounter, session: current };
  }
  return spend(setPersonalForm(current, id, { ...source, maintainedRound: encounter.round },
    operation === "activate" && source.effectId === "intangibilidade" ? encounter.round : undefined));
}
