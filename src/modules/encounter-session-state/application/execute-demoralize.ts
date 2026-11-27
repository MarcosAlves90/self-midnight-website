import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
import { projectCharacterDefenses } from "@/modules/character-defense";
import {
  resolveOpposedCheck,
  type D20Roller,
  type CheckModifier,
} from "@/modules/check-resolution";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  advanceConditionDurations,
  applySessionEvent,
  collectTemporaryModifiers,
  getSessionAbilityRankProjection,
  getSessionActionRestriction,
  getSessionAwareness,
  getSessionCheckRestriction,
  type SessionState,
} from "@/modules/session-state";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";

import type {
  DemoralizeInput,
  DemoralizeOccurrence,
  DemoralizeResistance,
} from "@/modules/session-state/domain/demoralize";
export type {
  DemoralizeInput,
  DemoralizeOccurrence,
} from "@/modules/session-state/domain/demoralize";

export function parseDemoralizeInput(value: unknown): DemoralizeInput {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Dados de desmoralização inválidos.");
  }
  const body = value as Record<string, unknown>;
  const fields = [
    "expectedVersion",
    "actorId",
    "targetId",
    "method",
    "interaction",
    "leverage",
  ];
  if (
    Object.keys(body).length !== fields.length ||
    fields.some((field) => !Object.prototype.hasOwnProperty.call(body, field))
  ) {
    throw new Error("Campos de desmoralização inválidos.");
  }
  const { expectedVersion, actorId, targetId, method, interaction, leverage } =
    body;
  if (
    typeof expectedVersion !== "number" ||
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 1 ||
    typeof actorId !== "string" ||
    actorId.trim() === "" ||
    typeof targetId !== "string" ||
    targetId.trim() === "" ||
    (method !== "intimidation" && method !== "taunt") ||
    (interaction !== "understands" &&
      interaction !== "cannot-understand" &&
      interaction !== "unaware" &&
      interaction !== "immune") ||
    (leverage !== 0 &&
      leverage !== -5 &&
      leverage !== -2 &&
      leverage !== 2 &&
      leverage !== 5)
  ) {
    throw new Error("Adjudicação de desmoralização inválida.");
  }
  return { expectedVersion, actorId, targetId, method, interaction, leverage };
}

function skillMods(
  skillId: string,
  character: CharacterDocument,
  participantId: string,
  session: SessionState,
) {
  const skill =
    character.skills.find(({ id }) => id === skillId) ??
    INITIAL_SKILLS.find(({ id }) => id === skillId);
  if (!skill) throw new Error("Perícia contextual inválida.");
  return getCharacterSkillCheckModifiers({
    skill,
    attributes: character.attributes,
    session,
    participantId,
  });
}

function total(modifiers: readonly CheckModifier[]) {
  return modifiers.reduce((sum, modifier) => sum + modifier.value, 0);
}

export function executeDemoralize(
  encounter: EncounterState,
  session: SessionState,
  input: DemoralizeInput,
  actor: CharacterDocument,
  target: CharacterDocument,
  adjudicatorId: string,
  roll: D20Roller,
) {
  const { actorId, targetId } = input;
  if (
    !encounter.started ||
    encounter.activeParticipantId !== actorId ||
    actorId === targetId
  ) {
    throw new Error(
      "Selecione outro participante e use a ação no turno do autor.",
    );
  }
  const matches = (id: string, sheet: CharacterDocument) => {
    const participant = encounter.participants[id];
    return (
      participant &&
      participant.kind !== "object" &&
      session.participants[id]?.kind !== "object" &&
      session.participants[id] !== undefined &&
      participant.characterId === sheet.id &&
      getEncounterParticipantUserId(participant) === sheet.userId
    );
  };
  if (!matches(actorId, actor) || !matches(targetId, target)) {
    throw new Error("Autor e alvo precisam de fichas vinculadas ao encontro.");
  }
  const actionRestriction = getSessionActionRestriction(session, actorId);
  if (
    actionRestriction === "stunned" ||
    getSessionAwareness(session, actorId) === "unaware" ||
    getSessionCheckRestriction(session, actorId, "PRE") === "automatic-failure"
  ) {
    throw new Error("O autor não pode realizar esta ação.");
  }
  if (
    input.method === "taunt" &&
    !actor.advantages.some(
      (entry) => entry.advantageId === "provocar" && entry.ranks > 0,
    )
  )
    throw new Error("Enganação requer a vantagem Provocar.");

  const id = `demoralize:${input.expectedVersion}:${actorId}:${targetId}`;
  const occurrence: DemoralizeOccurrence = {
    ...input,
    id,
    adjudicatorId,
    round: encounter.round,
    outcome: "blocked",
  };
  const nextEncounter = applyEncounterEvent(encounter, {
    type: "spend-action",
    participantId: actorId,
    // Dazed characters can take just one standard action. Spend the unused
    // move allowance as well so the generic event route cannot grant a second.
    actionType: actionRestriction === "dazed" ? "full" : "standard",
    actionNature: "mental",
  }).state;
  if (
    input.interaction === "unaware" ||
    input.interaction === "immune" ||
    getSessionAwareness(session, targetId) === "unaware" ||
    (["INT", "PRO", "PRE"] as const).some(
      (ability) =>
        getSessionCheckRestriction(session, targetId, ability) ===
        "automatic-failure",
    )
  ) {
    return { encounter: nextEncounter, session, occurrence };
  }

  const will = projectCharacterDefenses({
    attributes: target.attributes,
    defenses: target.defenses,
    session,
    participantId: targetId,
  }).vontade.total;
  const possible: {
    id: DemoralizeResistance;
    kind: "defesa" | "pericia";
    modifiers: readonly CheckModifier[];
  }[] = [
    {
      id: "insight",
      kind: "pericia",
      modifiers: skillMods("INTUICAO", target, targetId, session),
    },
    {
      id: "will",
      kind: "defesa",
      modifiers: [
        { label: "Vontade", value: will },
        ...collectTemporaryModifiers(session, targetId, "defesa"),
      ],
    },
  ];
  if (input.method === "taunt")
    possible.push({
      id: "deception",
      kind: "pericia",
      modifiers: skillMods("ENGANACAO", target, targetId, session),
    });
  const resistance = possible.reduce((best, candidate) =>
    total(candidate.modifiers) > total(best.modifiers) ? candidate : best,
  );
  const offense = [
    ...skillMods(
      input.method === "taunt" ? "ENGANACAO" : "INTIMIDACAO",
      actor,
      actorId,
      session,
    ),
  ];
  const intelligence = getSessionAbilityRankProjection(
    session,
    targetId,
    "INT",
  );
  const intellectRank =
    intelligence.status === "known"
      ? intelligence.effectiveRank
      : (target.attributes.find(({ id }) => id === "INT")?.value ?? 0);
  if (input.interaction === "cannot-understand")
    offense.push({ label: "Comunicação", value: -5 });
  if (intellectRank === -5)
    offense.push({ label: "Intelecto do alvo", value: -5 });
  if (input.leverage !== 0)
    offense.push({ label: "Circunstância", value: input.leverage });

  const result = resolveOpposedCheck(
    {
      first: { label: "Desmoralizar", kind: "pericia", modifiers: offense },
      second: {
        label: resistance.id,
        kind: resistance.kind,
        modifiers: resistance.modifiers,
      },
    },
    roll,
  );
  const degree = result.winner === "first" ? result.first.degree : 0;
  const outcome = degree >= 4 ? "disabled" : degree > 0 ? "impaired" : "failed";
  const withCheck: DemoralizeOccurrence = {
    ...occurrence,
    outcome,
    resistance: resistance.id,
    checkTotal: result.first.total,
    resistanceTotal: result.second.total,
    degree,
  };
  if (outcome === "failed")
    return { encounter: nextEncounter, session, occurrence: withCheck };

  const conditionInstanceId = `${id}:condition`;
  const applied = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: conditionInstanceId,
      participantId: targetId,
      conditionId: outcome,
      label: outcome === "disabled" ? "Desabilitado" : "Prejudicado",
      components: ["condition"],
      source: "demoralize",
      effectSource: id,
      duration: { kind: "rounds", remaining: 2 },
    },
  });
  return {
    encounter: nextEncounter,
    session: applied.state,
    occurrence: { ...withCheck, conditionInstanceId },
  };
}

// The generic Delay event can advance the round without going through the
// normal turn-duration pipeline. Demoralize still expires at that boundary.
export function advanceDemoralizeAfterDelay(
  before: EncounterState,
  after: EncounterState,
  session: SessionState | undefined,
): SessionState | undefined {
  if (
    after.round <= before.round ||
    !session ||
    !Object.values(session.participants).some(({ conditions }) =>
      conditions.some(({ source }) => source === "demoralize"),
    )
  )
    return undefined;
  return advanceConditionDurations(session, "demoralize");
}
