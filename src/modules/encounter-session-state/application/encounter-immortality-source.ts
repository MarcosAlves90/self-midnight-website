import type { CharacterDocument } from "@/lib/types/character";
import { getEncounterParticipantUserId, type EncounterState } from "@/modules/encounter-state";
import { hasSuppressedActivePower } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { getPowerEffectProfile } from "@/modules/powers/domain/power-effect-profile";
import type { SessionState } from "@/modules/session-state";
import { projectEncounterPowerOptions } from "./project-encounter-power-options";

const IMMORTALITY = "imortalidade";

export function getEncounterImmortalitySources(
  encounter: EncounterState,
  session: SessionState,
  id: string,
  sheet: CharacterDocument | null,
) {
  const participant = Object.hasOwn(encounter.participants, id) ? encounter.participants[id] : undefined;
  if (!sheet || participant?.kind === "object" || !participant?.characterId ||
      participant.characterId !== sheet.id || getEncounterParticipantUserId(participant) !== sheet.userId ||
      session.participants[id]?.kind !== "character") return [];
  let powers: CharacterDocument["powers"];
  try { powers = projectEncounterPowerOptions(encounter, session, id, sheet).powers; }
  catch { return []; }
  const counts = new Map<string, number>();
  for (const power of powers) counts.set(power.id, (counts.get(power.id) ?? 0) + 1);
  return powers.flatMap((power) => {
    if (!power.id?.trim() || counts.get(power.id) !== 1 ||
        !power.effects.some(({ id: effectId }) => effectId === IMMORTALITY) ||
        hasSuppressedActivePower(encounter.nullifySuppressions, id, power.id)) return [];
    try {
      const effect = getPowerEffectProfile(power, IMMORTALITY);
      if (effect.action !== "nenhuma" || effect.duration !== "permanente" || effect.range !== "pessoal" ||
          !Number.isSafeInteger(effect.rank) || effect.rank < 1) return [];
      const limited = power.modifiers.some((modifier) => {
        const targets = modifier.appliesTo ?? modifier.modifier.appliesTo;
        return modifier.modifierId === "limitado" && (targets === undefined || targets.includes(IMMORTALITY));
      });
      return [{ powerId: power.id, effectiveRank: effect.rank, limited, available: true as const }];
    } catch { return []; }
  }).sort((a, b) => Number(a.limited) - Number(b.limited) ||
    b.effectiveRank - a.effectiveRank || a.powerId.localeCompare(b.powerId));
}
