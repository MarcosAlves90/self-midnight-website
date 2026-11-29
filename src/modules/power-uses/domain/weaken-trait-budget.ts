import { getWeakenDefenseTargetInvestment } from "../../character-defense/domain/project-character-defenses";
import {
  clampSessionWeakenLoss,
  getWeakenedTraitPoints,
  type SessionState,
} from "../../session-state";
import { getWeakenedTraitId } from "./weaken-resolution";

export type WeakenDefenseSheet = NonNullable<
  Parameters<typeof getWeakenDefenseTargetInvestment>[1]
>;

/** Shared source-rank and total purchased-investment budget for Weaken rolls. */
export function resolveWeakenTraitBudget(input: {
  session: SessionState;
  targetId: string;
  requestedTraitId: string;
  targetCharacter: WeakenDefenseSheet | undefined;
  powerId: string;
  effectId: string;
}) {
  const { session, targetId, targetCharacter, powerId, effectId } = input;
  const defense = getWeakenDefenseTargetInvestment(
    input.requestedTraitId,
    targetCharacter,
  );
  const traitId = defense?.defenseId ?? input.requestedTraitId;
  const canonicalId = getWeakenedTraitId(powerId, effectId, traitId);
  const source = `power:${powerId}:effect:${effectId}`;
  const legacySourcePrefix = `${source}:trait:`;
  const existingTraits = session.participants[targetId]?.weakenedTraits ?? [];
  const matchingTraits = existingTraits.filter((trait) =>
    defense === undefined
      ? trait.id === canonicalId
      : (trait.source === source ||
          (trait.source === undefined &&
            trait.id.startsWith(legacySourcePrefix))) &&
        getWeakenDefenseTargetInvestment(trait.traitId, targetCharacter)
          ?.defenseId === defense.defenseId,
  );
  const current =
    matchingTraits.find((trait) => trait.id === canonicalId) ??
    matchingTraits[0];
  const alreadyLost = matchingTraits.reduce(
    (total, trait) => total + trait.points,
    0,
  );
  return {
    current,
    traitId,
    source,
    weakenedTraitId: current?.id ?? canonicalId,
    alreadyLost,
    clampLoss: (loss: number) => {
      const allowed = clampSessionWeakenLoss(session, targetId, traitId, loss);
      if (defense === undefined || allowed === 0) return allowed;
      const remaining = Math.max(
        0,
        defense.investment -
          getWeakenedTraitPoints(session, targetId, defense.defenseId),
      );
      return Math.min(allowed, remaining);
    },
  };
}
