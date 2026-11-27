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
  getSessionActionRestriction,
  hasSessionAbsentAbility,
  type SessionState,
} from "@/modules/session-state";

const CONTROL_CONDITIONS = new Set([
  "compelled",
  "compulsao",
  "controlled",
  "controlado",
  "controlada",
]);

export function getExtraEffortAfflictionResistanceOptions(
  encounter: EncounterState,
  session: SessionState | undefined,
  participantId: string,
) {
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
    hasSessionAbsentAbility(session, participantId, "VIG") ||
    combatant.conditions.some(({ conditionId }) =>
      CONTROL_CONDITIONS.has(conditionId),
    )
  )
    return [];

  const schedules = (
    encounter.afflictionRecoverySchedule?.pending ?? []
  ).filter(({ request }) => request.targetId === participantId);
  const sourceFor = ({ request }: AfflictionRecoverySchedule) =>
    `power:${request.power.id}:effect:${request.effectId}`;
  return schedules.flatMap((schedule) => {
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
    return conditions.length > 0 &&
      conditions.every(({ stage }) => stage === 1 || stage === 2)
      ? [
          {
            id: schedule.id,
            label: conditions.map(({ label }) => label).join(", "),
          },
        ]
      : [];
  });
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
  const eligible = getExtraEffortAfflictionResistanceOptions(
    encounter,
    session,
    input.participantId,
  );
  const schedule = encounter.afflictionRecoverySchedule?.pending.find(
    ({ id }) => id === input.scheduleId,
  );
  if (!schedule || !eligible.some(({ id }) => id === schedule.id)) {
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
  const { save } = createAfflictionStages(
    schedule.request.power,
    schedule.request.effectId,
    input.participantId,
    "extra-effort-resistance",
  );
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
    session,
  );
  const used = applySessionEvent(session, {
    type: "use-extra-effort",
    participantId: input.participantId,
    turnKey: `${encounter.round}:${input.participantId}`,
    benefit: "save",
  });
  const result = executeAfflictionRecoverySave(
    used.state,
    {
      ...schedule.request,
      modifiers: [
        {
          label: save === "vontade" ? "Vontade" : "Fortitude",
          value: defense.total,
        },
      ],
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
