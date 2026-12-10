import { ENHANCED_TRAIT_ID, findBuildTrait, readEnhancedBuildRows } from "@/modules/powers/domain/enhanced-trait-build";
import type { SecondChanceCombatFocus } from "@/modules/advantages/domain/second-chance";
import type { ExtraLimbsGrabOption } from "./extra-limbs-grab";
import type { SceneControlOption } from "./scene-control-options";
import { isBasicBestowLuckControl } from "@/modules/power-uses/domain/luck-control-profile";
import { readBasicDeflectSource } from "@/modules/power-uses/domain/deflect-profile";
import type { CharacterDocument } from "@/lib/types/character";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { readBasicEnhancedTraitSource } from "@/modules/power-uses/domain/enhanced-trait-profile";
import { readBasicPersonalSizeSource } from "@/modules/power-uses/domain/maintained-personal-size";
import { readBasicPersonalFormSource } from "@/modules/power-uses/domain/personal-form-profile";
import { canSustainPersonalForm } from "@/modules/power-uses/domain/personal-form-session";
import type { SessionState } from "@/modules/session-state";

export type PersonalPowerKind = "manage-personal-size" | "manage-enhanced-trait" | "manual-enhanced-trait" | "manage-personal-form" | "prepare-deflect" | "bestow-hero-point";
export interface EncounterPersonalPowerOption { powerId: string; name: string; kind: PersonalPowerKind; hint: string }
export interface EncounterPersonalPowerOptions { version: number; actorId: string | null; powers: readonly EncounterPersonalPowerOption[]; scenePowers?: readonly SceneControlOption[]; secondChance?: readonly { focus: SecondChanceCombatFocus; approved: boolean }[]; extraLimbs?: readonly ExtraLimbsGrabOption[] }

export function canInspectPersonalPowerOptions(
  encounter: { adminId: string; participantUserIds: readonly string[]; state: EncounterState },
  userId: string, isAdministrator: boolean, chosenActorId?: string,
) {
  const id = chosenActorId ?? encounter.state.activeParticipantId;
  const actor = id && Object.hasOwn(encounter.state.participants, id) ? encounter.state.participants[id] : undefined;
  return (isAdministrator && encounter.adminId === userId) ||
    (id === encounter.state.activeParticipantId && !!actor && encounter.participantUserIds.includes(userId) && getEncounterParticipantUserId(actor) === userId);
}

export function listPersonalPowerOptions(state: EncounterState, session: SessionState, sheet: CharacterDocument, chosenActorId?: string): EncounterPersonalPowerOption[] {
  const id = chosenActorId ?? state.activeParticipantId;
  const actor = id && Object.hasOwn(state.participants, id) ? state.participants[id] : undefined;
  if (!id || !state.started || !actor || actor.characterId !== sheet.id ||
      getEncounterParticipantUserId(actor) !== sheet.userId || session.participants[id]?.kind !== "character") return [];
  return sheet.powers.flatMap((power): EncounterPersonalPowerOption[] => {
    if (sheet.powers.filter(({ id }) => id === power.id).length !== 1 ||
        !canSustainPersonalForm(session, id, power.id, state.nullifySuppressions)) return [];
    if (isBasicBestowLuckControl(power)) return [{ powerId: power.id, name: power.name, kind: "bestow-hero-point", hint: "Conceder um ponto heróico · reação" }];
    if (id !== state.activeParticipantId) return [];
    const size = readBasicPersonalSizeSource(power);
    if (size) return [{ powerId: power.id, name: power.name, kind: "manage-personal-size", hint: `${size.effect === "crescimento" ? "Crescimento" : "Encolhimento"} ${size.rank}` }];
    const enhanced = readBasicEnhancedTraitSource(power);
    if (enhanced) return [{ powerId: power.id, name: power.name, kind: "manage-enhanced-trait",
      hint: enhanced.additions.map(({ traitId, rank }) => `${rank > 0 ? "+" : ""}${rank} ${findBuildTrait(traitId)?.label ?? traitId}`).join(", ") }];
    const enhancedOptions = power.effectOptions?.[ENHANCED_TRAIT_ID];
    if (power.effects.some(({ id }) => id === ENHANCED_TRAIT_ID) && enhancedOptions &&
        readEnhancedBuildRows(enhancedOptions)) {
      const conditions = power.modifiers.filter(({ modifierId }) => modifierId === "limitado")
        .map(({ options }) => options?.enhancedTraitCondition)
        .filter((condition): condition is string => typeof condition === "string" && condition.trim().length > 0);
      return [{ powerId: power.id, name: power.name, kind: "manual-enhanced-trait",
        hint: conditions.length
          ? "Aplicação manual com o mestre. Condição: " + conditions.join("; ")
          : "Este perfil de Característica Aumentada precisa ser aplicado manualmente com o mestre." }];
    }
    const deflect = readBasicDeflectSource(power);
    if (deflect) return [{ powerId: power.id, name: power.name, kind: "prepare-deflect", hint: `Deflexão ${deflect.rank} · ação padrão` }];
    const form = readBasicPersonalFormSource(power);
    if (form) return [{ powerId: power.id, name: power.name, kind: "manage-personal-form",
      hint: form.effectId === "morfar" ? form.alternateAppearance : form.rank === 1 ? "Forma fluida" : "Forma gasosa" }];
    return [];
  });
}
