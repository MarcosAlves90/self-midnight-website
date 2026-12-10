import { getEffectDescriptors } from "@/modules/powers/domain/effect-descriptors";
import {
  applyEncounterEvent,
  type EncounterState,
} from "@/modules/encounter-state";
import { getPowerConcentrationAfflictionIdentity } from "@/modules/power-uses/domain/concentration-affliction-ledger";
import { getPowerEffectProfile, type Power } from "@/modules/powers";
import type {
  CounteringEffectRef,
  CounteringInput,
  CounteringOccurrence,
} from "./countering-types";

export interface PersistentCounteringRef
  extends CounteringEffectRef, CounteringOccurrence {
  subjectId: string;
}

export function counteringManifestationRef(
  input: CounteringInput,
): PersistentCounteringRef | undefined {
  return input.manifestation
    ? { ...input.source, subjectId: input.subjectId, ...input.manifestation }
    : undefined;
}

export interface PersistentCounteringManifestation {
  reference: PersistentCounteringRef;
  /** Distinguishes an updated manifestation from a stale review of the same identity. */
  binding: string;
  label: string;
  rank: number;
  descriptors: readonly string[];
  power: Power;
}

interface StoredManifestation {
  reference: PersistentCounteringRef;
  power: Power;
  appliedRank?: number;
  binding: string;
}

function stored(state: EncounterState): StoredManifestation[] {
  const matches: StoredManifestation[] = [];
  for (const entry of state.secondaryEffectSchedule?.pending ?? []) {
    if (!entry.occurrenceId) continue;
    const { use } = entry.request;
    const expectedEffect = {
      damage: "dano",
      affliction: "aflicao",
      weaken: "enfraquecer",
    }[entry.kind];
    if (use.rule.effectId !== expectedEffect) continue;
    matches.push({
      reference: {
        kind: "secondary",
        occurrenceId: entry.occurrenceId,
        participantId: use.actorId,
        subjectId: use.targetId,
        powerId: use.power.id,
        effectId: use.rule.effectId,
      },
      power: use.power,
      appliedRank:
        "damageRank" in entry.request
          ? entry.request.damageRank
          : "effectRank" in entry.request
            ? entry.request.effectRank
            : undefined,
      binding: JSON.stringify([
        entry.occurrenceId,
        entry.initialTurnKey,
        entry.dueTurnKey,
      ]),
    });
  }
  for (const entry of state.concentrationAfflictions ?? []) {
    if (entry.encounterId !== state.id || entry.effectId !== "aflicao")
      continue;
    const occurrenceId = getPowerConcentrationAfflictionIdentity(entry);
    matches.push({
      reference: {
        kind: "concentration-affliction",
        occurrenceId,
        participantId: entry.actorId,
        subjectId: entry.targetId,
        powerId: entry.power.id,
        effectId: entry.effectId,
      },
      power: entry.power,
      appliedRank: entry.effectRank,
      binding: JSON.stringify([
        occurrenceId,
        entry.conditionInstanceIdPrefix,
        entry.lastMaintainedTurnKey,
      ]),
    });
  }
  for (const entry of state.concentrationWeakens ?? []) {
    const { request } = entry;
    if (request.effectId !== "enfraquecer") continue;
    matches.push({
      reference: {
        kind: "concentration-weaken",
        occurrenceId: entry.id,
        participantId: request.actorId,
        subjectId: request.targetId,
        powerId: request.power.id,
        effectId: request.effectId,
      },
      power: request.power,
      appliedRank: request.confirmedHitRank,
      binding: JSON.stringify([entry.id, entry.lastMaintainedRound]),
    });
  }
  return matches;
}

export function listPersistentCounteringManifestations(
  state: EncounterState,
): PersistentCounteringManifestation[] {
  return stored(state).flatMap(({ reference, power, appliedRank, binding }) => {
    if (
      !Object.hasOwn(state.participants, reference.participantId) ||
      !Object.hasOwn(state.participants, reference.subjectId) ||
      getEffectDescriptors(power, reference.effectId).length === 0
    )
      return [];
    try {
      const profile = getPowerEffectProfile(power, reference.effectId);
      const rank = appliedRank ?? profile.rank;
      if (
        !Number.isSafeInteger(rank) ||
        rank < 1 ||
        !Number.isSafeInteger(rank + 20)
      )
        return [];
      return [
        {
          reference,
          power,
          binding: JSON.stringify([binding, rank, getEffectDescriptors(power, reference.effectId)]),
          label: `${power.name} · ${profile.effect.name}`,
          rank,
          descriptors: [...getEffectDescriptors(power, reference.effectId)],
        },
      ];
    } catch {
      return [];
    }
  });
}

export function findPersistentCounteringManifestation(
  state: EncounterState,
  ref: PersistentCounteringRef,
): PersistentCounteringManifestation | undefined {
  const matches = listPersistentCounteringManifestations(state).filter(
    ({ reference }) =>
      reference.kind === ref.kind &&
      reference.occurrenceId === ref.occurrenceId &&
      reference.participantId === ref.participantId &&
      reference.subjectId === ref.subjectId &&
      reference.powerId === ref.powerId &&
      reference.effectId === ref.effectId,
  );
  return matches.length === 1 ? matches[0] : undefined;
}

/** Only stop the selected secondary pulse or concentration, not the character's power,
 *  a completed pulse's consequences, or an unrelated pending manifestation. */
export function endPersistentCounteringManifestation(
  state: EncounterState,
  ref: PersistentCounteringRef,
  expectedBinding: string,
): EncounterState {
  const manifestation = findPersistentCounteringManifestation(state, ref);
  if (!manifestation || manifestation.binding !== expectedBinding) {
    throw new Error("A manifestação vinculada mudou ou deixou de existir.");
  }
  switch (ref.kind) {
    case "secondary":
      return applyEncounterEvent(state, {
        type: "replace-secondary-effect-schedule",
        schedule: {
          pending: (state.secondaryEffectSchedule?.pending ?? []).filter(
            ({ occurrenceId, request: { use } }) =>
              occurrenceId !== ref.occurrenceId ||
              use.actorId !== ref.participantId ||
              use.targetId !== ref.subjectId ||
              use.power.id !== ref.powerId ||
              use.rule.effectId !== ref.effectId,
          ),
        },
      }).state;
    case "concentration-affliction":
      return applyEncounterEvent(state, {
        type: "remove-concentration-affliction",
        concentrationId: ref.occurrenceId,
      }).state;
    case "concentration-weaken":
      return applyEncounterEvent(state, {
        type: "remove-concentration-weaken",
        concentrationId: ref.occurrenceId,
      }).state;
  }
}
