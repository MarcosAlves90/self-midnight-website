import type { CharacterDocument } from "@/lib/types/character";
import type { CheckModifier } from "@/modules/check-resolution";
import { getEnhancedTraitRank } from "@/modules/power-uses/domain/enhanced-trait-session";
import {
  getWeakenedTraitPoints,
  type SessionState,
} from "@/modules/session-state";
import { getGeneralAttackAdvantage } from "@/modules/advantages/domain/combat-advantage-profile";
import {
  getSheetAttackSpecialty,
  readAttackProfileSelection,
} from "@/modules/powers/domain/sheet-attack-profile";
import { attackEffectFitsPowerLevel } from "@/modules/powers/domain/power-validation";
import type { Power } from "@/modules/powers/domain/types";

interface SheetAttackContext {
  character: CharacterDocument;
  power: Power;
  effectId: string;
  range: "perto" | "distancia";
  rank: number;
  permanentBase: readonly CheckModifier[];
  session: SessionState;
  participantId: string;
}

/** Roll the same declared specialization the build validates. Reject stale
 * declarations, but keep sheets without a declaration usable as before. */
export function linkedSheetAttackModifiers({
  character,
  power,
  effectId,
  range,
  rank,
  permanentBase,
  session,
  participantId,
}: SheetAttackContext): CheckModifier[] {
  const { declared, conflict } = readAttackProfileSelection(power, effectId);
  if (conflict)
    throw new Error(
      "Ataques Ligados devem compartilhar o mesmo perfil de ataque.",
    );
  const specialty = getSheetAttackSpecialty(character, power, effectId, range);
  if (declared && specialty === undefined) {
    throw new Error(
      "O perfil de ataque aponta para uma especialização que não está disponível na ficha.",
    );
  }
  const general = getGeneralAttackAdvantage(
    character.advantages,
    range === "perto" ? "close" : "ranged",
  );
  const ability = range === "perto" ? "LUT" : "DES";
  const enhancedAbility = getEnhancedTraitRank(
    session,
    participantId,
    "ability",
    ability,
  );
  const enhancedSkill = specialty
    ? getEnhancedTraitRank(session, participantId, "skill", specialty.id)
    : 0;
  const purchased =
    permanentBase.reduce((sum, { value }) => sum + value, 0) +
    (specialty?.value ?? 0) +
    (general?.value ?? 0) +
    enhancedAbility +
    enhancedSkill;
  if (!attackEffectFitsPowerLevel(rank, purchased, character.status.powerLevel))
    throw new Error(
      "O bônus de ataque mais a graduação do efeito excede 2 × o Nível de Poder.",
    );
  const result: CheckModifier[] = [];
  if (specialty)
    result.push({
      label: specialty.label,
      value:
        specialty.value +
        enhancedSkill -
        getWeakenedTraitPoints(session, participantId, specialty.id),
    });
  if (general) result.push(general);
  return result;
}
