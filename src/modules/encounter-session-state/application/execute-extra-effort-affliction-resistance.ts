import { withoutAgencyActionGate } from "@/modules/session-state/domain/session-agency";
import { resolveSavingThrow } from "@/modules/combat-resolution";
import type { ControlAfflictionResistance } from "@/modules/session-state/domain/types";
import { doesControlSourceRemain, isControlCondition } from "@/modules/extra-effort-uses/domain/deferred-resistance-fatigue";
import type { CharacterDocument } from "@/lib/types/character";
import { projectCharacterDefenses } from "@/modules/character-defense";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import type { D20Roller } from "@/modules/check-resolution";
import {
  createAfflictionStages,
  executeAfflictionRecoverySave,
  type AfflictionRecoverySchedule,
} from "@/modules/power-uses";
import {
  applySessionEvent,
  consumeTemporaryModifiersForCheck,
  getSessionActionRestriction,
  hasSessionAbsentAbility,
  type SessionState,
} from "@/modules/session-state";

function sourceFor({ request }: AfflictionRecoverySchedule) {
  return `power:${request.power.id}:effect:${request.effectId}`;
}

const controlledPrefix = "control-affliction:";
type ResistanceCandidate = {
  id: string;
  label: string;
  source: string;
  defersFatigue: boolean;
} & (
  | { kind: "ordinary"; schedule: AfflictionRecoverySchedule }
  | { kind: "controlled"; proof: ControlAfflictionResistance; conditionIds: string[] }
);

function getCandidates(
  encounter: EncounterState,
  session: SessionState | undefined,
  participantId: string,
): ResistanceCandidate[] {
  if (
    !session ||
    !encounter.started ||
    encounter.activeParticipantId !== participantId
  )
    return [];
  const participant = encounter.participants[participantId];
  const combatant = session.participants[participantId];
  if (
    !participant?.characterId ||
    participant.kind === "object" ||
    !combatant ||
    combatant.kind === "object" ||
    combatant.extraEffort.usedTurnKey ===
      `${encounter.round}:${participantId}` ||
    getSessionActionRestriction(session, participantId) === "stunned" ||
    hasSessionAbsentAbility(session, participantId, "VIG")
  )
    return [];

  const schedules = (
    encounter.afflictionRecoverySchedule?.pending ?? []
  ).filter(({ request }) => request.targetId === participantId);
  const options = schedules.flatMap<ResistanceCandidate>((schedule) => {
    // Current engine-generated schedules store no base defense. A legacy
    // nonempty modifier snapshot cannot safely be combined with live defenses.
    if (schedule.request.modifiers.length > 0) return [];
    const source = sourceFor(schedule);
    // The ordinary recovery resolver uses power/effect provenance, not attacker ID.
    // If two imported powers collide, do not clear either ambiguous source.
    if (schedules.filter((item) => sourceFor(item) === source).length !== 1)
      return [];
    const conditions = combatant.conditions.filter(
      (item) => item.source === source,
    );
    // Resist the source of control itself, not an unrelated Affliction while
    // the character's other choices are controlled.
    const defersFatigue = doesControlSourceRemain(combatant.conditions, source);
    if (!defersFatigue && combatant.conditions.some(({ conditionId }) =>
      isControlCondition(conditionId),
    )) return [];
    return conditions.length > 0 &&
      conditions.every(({ stage }) => stage === 1 || stage === 2)
      ? [
          {
            id: schedule.id,
            kind: "ordinary",
            label: conditions.map(({ label }) => label).join(", "),
            source,
            schedule,
            defersFatigue,
          },
        ]
      : [];
  });

  const seen = new Set<string>();
  for (const condition of combatant.conditions) {
    const proof = condition.controlAfflictionResistance;
    const source = condition.source;
    if (!proof || !source || condition.stage !== 3 || !isControlCondition(condition.conditionId) ||
      seen.has(proof.groupId) || !encounter.participants[proof.actorId]) continue;
    const siblings = combatant.conditions.filter((member) => member.source === source);
    if (siblings.some((member) => member.stage !== 3 ||
      member.controlAfflictionResistance?.groupId !== proof.groupId ||
      member.controlAfflictionResistance.actorId !== proof.actorId ||
      member.controlAfflictionResistance.effectId !== proof.effectId ||
      member.controlAfflictionResistance.save !== proof.save ||
      member.controlAfflictionResistance.difficulty !== proof.difficulty ||
      JSON.stringify(member.controlAfflictionResistance.descriptors) !== JSON.stringify(proof.descriptors),
    )) continue;
    seen.add(proof.groupId);
    options.push({
      kind: "controlled", id: controlledPrefix + proof.groupId,
      label: siblings.map(({ label }) => label).join(", "),
      source, proof, defersFatigue: true,
      conditionIds: siblings.map(({ id }) => id),
    });
  }
  return options;
}

export function getExtraEffortAfflictionResistanceOptions(
  encounter: EncounterState,
  session: SessionState | undefined,
  participantId: string,
) {
  return getCandidates(encounter, session, participantId).map(({ id, label, defersFatigue }) =>
    ({ id, label, defersFatigue }));
}

export function hasExtraEffortAfflictionResistanceSource(
  encounter: EncounterState,
  session: SessionState | undefined,
  participantId: string,
  id: string,
) {
  if (id.startsWith(controlledPrefix)) {
    const groupId = id.slice(controlledPrefix.length);
    return session?.participants[participantId]?.conditions.some((condition) =>
      condition.controlAfflictionResistance?.groupId === groupId);
  }
  return encounter.afflictionRecoverySchedule?.pending.some((schedule) => schedule.id === id);
}

export function executeExtraEffortAfflictionResistance(
  encounter: EncounterState,
  session: SessionState,
  input: { participantId: string; scheduleId: string },
  character: Pick<
    CharacterDocument,
    "id" | "userId" | "attributes" | "defenses"
  >,
  rollD20?: D20Roller,
) {
  const candidate = getCandidates(encounter, session, input.participantId)
    .find(({ id }) => id === input.scheduleId);
  if (!candidate) {
    throw new Error(
      "Esta Aflição não está disponível para Resistência por Esforço Extra neste turno.",
    );
  }
  const owner = encounter.participants[input.participantId];
  if (
    owner.characterId !== character.id ||
    getEncounterParticipantUserId(owner) !== character.userId
  ) {
    throw new Error(
      "A ficha vinculada ao encontro não corresponde ao participante.",
    );
  }
  const save = candidate.kind === "controlled" ? candidate.proof.save : createAfflictionStages(
    candidate.schedule.request.power,
    candidate.schedule.request.effectId,
    input.participantId,
    "extra-effort-resistance",
  ).save;
  const defense = projectCharacterDefenses({
    attributes: character.attributes,
    defenses: character.defenses,
    participantId: input.participantId,
    session,
  })[save];
  if (defense.absentAbilities?.length) {
    throw new Error(
      "O participante não pode usar esta resistência com uma habilidade ausente.",
    );
  }
  const action = applyEncounterEvent(
    encounter,
    {
      type: "spend-action",
      participantId: input.participantId,
      actionType: "free",
      actionNature: "mental",
    },
    candidate.defersFatigue ? withoutAgencyActionGate(session, input.participantId) : session,
  );
  const used = applySessionEvent(session, {
    type: "use-extra-effort",
    participantId: input.participantId,
    turnKey: `${encounter.round}:${input.participantId}`,
    benefit: "save",
    ...(candidate.defersFatigue ? { deferResistanceFatigueBySource: candidate.source } : {}),
  });
  const modifiers = [{
    label: save === "vontade" ? "Vontade" : "Fortitude",
    value: defense.total,
  }];
  if (candidate.kind === "controlled") {
    const { proof } = candidate;
    const temporary = consumeTemporaryModifiersForCheck(
      used.state, input.participantId, "salvamento", proof.descriptors,
    );
    const resolved = resolveSavingThrow({
      attackerId: proof.actorId,
      targetId: input.participantId,
      effectId: proof.effectId,
      save,
      difficulty: { kind: "cd", label: "CD", value: proof.difficulty },
      modifiers: [...modifiers, ...temporary.modifiers],
    }, rollD20);
    let nextSession = temporary.state;
    if (resolved.outcome === "resisted") {
      for (const conditionInstanceId of candidate.conditionIds) {
        nextSession = applySessionEvent(nextSession, {
          type: "remove-condition", participantId: input.participantId, conditionInstanceId,
        }).state;
      }
    }
    return { encounter: action.state, session: nextSession };
  }
  const { schedule } = candidate;
  const result = executeAfflictionRecoverySave(
    used.state,
    {
      ...schedule.request,
      modifiers,
    },
    rollD20,
  );
  return {
    encounter:
      result.status === "ended"
        ? applyEncounterEvent(action.state, {
            type: "remove-affliction-recovery-schedules",
            scheduleIds: [schedule.id],
          }).state
        : action.state,
    session: result.session,
  };
}
