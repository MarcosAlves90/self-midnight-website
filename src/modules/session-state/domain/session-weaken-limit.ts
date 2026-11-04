import { getAbilityIdFromTraitId } from "./ability-rank-snapshot";
import {
  hasSessionDebilitatedAbility,
  type DebilitatedAbilityId,
} from "./session-debilitated-ability";
import type { SessionState } from "./types";

export function clampSessionWeakenLoss(
  session: SessionState,
  participantId: string,
  traitId: string,
  loss: number,
): number {
  if (!Number.isInteger(loss) || loss < 0) {
    throw new Error("weaken loss must be a non-negative integer");
  }
  if (loss === 0) return 0;

  const abilityId = getAbilityIdFromTraitId(traitId);
  if (
    abilityId === undefined ||
    !hasSessionDebilitatedAbility(
      session,
      participantId,
      abilityId as DebilitatedAbilityId,
    )
  ) {
    return loss;
  }

  return 0;
}
