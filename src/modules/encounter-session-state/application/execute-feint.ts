import { recordRedirectTrick } from "@/modules/encounter-state/domain/redirect-trick";
import { hasPositiveAdvantage } from "@/modules/advantages";
import { grantEncounterSetUpFeints } from "@/modules/encounter-state/domain/feint-maneuver";
import { withGrabCheckConditions } from "./grab-check-conditions";
import { projectCharacterDefenses } from "@/modules/character-defense";
import { projectEncounterGrabMovement } from "@/modules/encounter-state/domain/grab-maneuver";
import { listChargeMovementModes } from "./prepare-ground-charge";
import { INITIAL_SKILLS } from "@/lib/character/skills";
import type { CharacterDocument } from "@/lib/types/character";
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
import { assertEncounterMutationAllowed } from "@/modules/encounter-state/domain/interpose-mutation-policy";
import {
  collectTemporaryModifiers,
  getSessionAbilityRankProjection,
  getSessionActionRestriction,
  getSessionAwareness,
  getSessionCheckRestriction,
  type SessionState,
} from "@/modules/session-state";
import { getCharacterSkillCheckModifiers } from "@/modules/skill-resolution";

const DECEPTION = "ENGANACAO";
const INSIGHT = "INTUICAO";

const ACROBATICS = "ACRO";
const INTIMIDATION = "INTIMIDACAO";
const FEINT_METHODS = [
  "deception",
  "agile-acrobatics",
  "agile-ground",
  "agile-flight",
  "startle",
] as const;
export type FeintMethod = (typeof FEINT_METHODS)[number];
type FeintSkill =
  | typeof DECEPTION
  | typeof INSIGHT
  | typeof ACROBATICS
  | typeof INTIMIDATION;
export interface FeintInput {
  actorId: string;
  targetId: string;
  expectedVersion: number;
  setUpAllyIds?: readonly string[];
  redirectTrick?: true;
  method?: FeintMethod;
}

export function parseFeintInput(raw: unknown): FeintInput {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    throw new Error("Informe o autor, o alvo e a versão do encontro.");
  const input = raw as Record<string, unknown>;
  const keys = [
    "actorId",
    "targetId",
    "expectedVersion",
    ...(Object.hasOwn(input, "setUpAllyIds") ? ["setUpAllyIds"] : []),
    ...(Object.hasOwn(input, "redirectTrick") ? ["redirectTrick"] : []),
    ...(Object.hasOwn(input, "method") ? ["method"] : []),
  ];
  if (
    Object.keys(input).length !== keys.length ||
    keys.some((k) => !Object.hasOwn(input, k))
  )
    throw new Error("Fintar recebeu campos inválidos.");
  const { actorId, targetId, expectedVersion } = input;
  if (
    typeof actorId !== "string" ||
    !actorId.trim() ||
    typeof targetId !== "string" ||
    !targetId.trim() ||
    typeof expectedVersion !== "number" ||
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 1
  )
    throw new Error("Informe autor, alvo e versão válidos para Fintar.");
  const method = FEINT_METHODS.find((candidate) => candidate === input.method);
  if (Object.hasOwn(input, "method") && !method)
    throw new Error("Método de finta inválido.");
  if (actorId === targetId) throw new Error("Escolha outro participante.");
  const setUpAllyIds = Object.hasOwn(input, "setUpAllyIds")
    ? validateSetUpAllyIds(input.setUpAllyIds)
    : undefined;
  if (
    Object.hasOwn(input, "redirectTrick") &&
    (input.redirectTrick !== true ||
      setUpAllyIds !== undefined ||
      method === "startle")
  )
    throw new Error(
      "Enganar para Redirecionar não se combina com Preparar Aliado.",
    );
  return {
    actorId,
    targetId,
    expectedVersion,
    ...(method === undefined ? {} : { method }),
    ...(input.redirectTrick === true ? { redirectTrick: true } : {}),
    ...(setUpAllyIds === undefined ? {} : { setUpAllyIds }),
  };
}

function validateSetUpAllyIds(value: unknown): readonly string[] {
  if (
    !Array.isArray(value) ||
    value.length < 1 ||
    value.length > 16 ||
    value.some(
      (id) =>
        typeof id !== "string" ||
        !id.trim() ||
        id.length > 768 ||
        id !== id.trim(),
    ) ||
    new Set(value).size !== value.length
  )
    throw new Error(
      "Selecione de um a 16 aliados distintos para Preparar Aliado.",
    );
  return [...value] as string[];
}

function validateSetUp(
  encounter: EncounterState,
  session: SessionState,
  request: FeintInput,
  character: CharacterDocument,
): readonly string[] | undefined {
  if (request.setUpAllyIds === undefined) return undefined;
  const beneficiaries = validateSetUpAllyIds(request.setUpAllyIds);
  const rank = character.advantages.reduce(
    (best, item) =>
      item.advantageId === "preparar_aliado" && Number.isSafeInteger(item.ranks)
        ? Math.max(best, item.ranks ?? 0)
        : best,
    0,
  );
  if (beneficiaries.length > rank)
    throw new Error(
      "Preparar Aliado permite um beneficiário por graduação na ficha.",
    );
  for (const id of beneficiaries) {
    const ally = Object.hasOwn(encounter.participants, id)
      ? encounter.participants[id]
      : undefined;
    if (
      id === request.actorId ||
      id === request.targetId ||
      !ally?.characterId ||
      ally.kind === "object" ||
      session.participants[id]?.kind !== "character" ||
      getSessionAwareness(session, id) === "unaware"
    )
      throw new Error(
        "Confirme aliados aptos a perceber a finta, diferentes do autor e do alvo.",
      );
  }
  const active =
    encounter.setUpFeints?.filter(
      (row) =>
        row.expiresAfterRound >= encounter.round &&
        (row.targetId !== request.targetId ||
          !beneficiaries.includes(row.beneficiaryId)),
    ) ?? [];
  if (active.length + beneficiaries.length > 128)
    throw new Error(
      "O encontro atingiu o limite de benefícios pendentes de Preparar Aliado.",
    );
  return beneficiaries;
}

function canUseAcrobatics(
  character: CharacterDocument,
  session: SessionState,
  id: string,
) {
  const learned =
    character.skills.find((entry) => entry.id === ACROBATICS)?.value ?? 0;
  return (
    !(getSessionCheckRestriction(session, id, "AGI") === "automatic-failure") &&
    (learned > 0 || hasPositiveAdvantage(character.advantages, "faz_tudo"))
  );
}

function modifiers(
  skillId: FeintSkill,
  character: CharacterDocument,
  id: string,
  session: SessionState,
) {
  const skill =
    character.skills.find((entry) => entry.id === skillId) ??
    INITIAL_SKILLS.find((entry) => entry.id === skillId);
  if (!skill) throw new Error("Perícia de Fintar não encontrada.");
  return getCharacterSkillCheckModifiers({
    skill,
    attributes: character.attributes,
    participantId: id,
    session,
  });
}

export function executeFeint(
  encounter: EncounterState,
  session: SessionState,
  request: FeintInput,
  actorSheet: CharacterDocument,
  targetSheet: CharacterDocument,
  roll: D20Roller,
  observeOwnCheck?: (face: number) => void,
): {
  encounter: EncounterState;
  summary: NonNullable<EncounterState["lastFeint"]>;
} {
  assertEncounterMutationAllowed(encounter);
  const { actorId, targetId } = request;
  const actor = encounter.participants[actorId];
  const target = encounter.participants[targetId];
  const matches = (id: string, sheet: CharacterDocument) => {
    const participant = encounter.participants[id];
    return (
      participant &&
      participant.kind !== "object" &&
      participant.characterId === sheet.id &&
      getEncounterParticipantUserId(participant) === sheet.userId &&
      session.participants[id]?.kind === "character"
    );
  };
  if (
    !encounter.started ||
    encounter.activeParticipantId !== actorId ||
    actorId === targetId ||
    !actor ||
    !target ||
    !matches(actorId, actorSheet) ||
    !matches(targetId, targetSheet)
  )
    throw new Error(
      "Fintar exige o turno do autor e outro personagem com ficha vinculada.",
    );

  const method = request.method ?? "deception";
  if (!FEINT_METHODS.includes(method))
    throw new Error("Método de finta inválido.");
  const agile =
    method === "agile-acrobatics" ||
    method === "agile-ground" ||
    method === "agile-flight";
  if (agile && !hasPositiveAdvantage(actorSheet.advantages, "finta_agil"))
    throw new Error("Este método exige Finta Ágil na ficha.");
  if (
    method === "startle" &&
    !hasPositiveAdvantage(actorSheet.advantages, "sobressaltar")
  )
    throw new Error("Este método exige Sobressaltar na ficha.");
  if (
    method === "agile-acrobatics" &&
    !canUseAcrobatics(actorSheet, session, actorId)
  )
    throw new Error("O personagem não pode usar Acrobacia nesta finta.");
  const restriction = getSessionActionRestriction(session, actorId);
  if (
    restriction === "stunned" ||
    getSessionAwareness(session, actorId) === "unaware" ||
    (!agile &&
      getSessionCheckRestriction(session, actorId, "PRE") ===
        "automatic-failure")
  )
    throw new Error("O autor não pode realizar esta ação.");

  if (
    request.redirectTrick !== undefined &&
    (request.redirectTrick !== true ||
      request.setUpAllyIds !== undefined ||
      method === "startle" ||
      !hasPositiveAdvantage(actorSheet.advantages, "redirecionar"))
  )
    throw new Error(
      "Enganar para Redirecionar exige a vantagem e não transfere o benefício.",
    );
  const beneficiaries = validateSetUp(encounter, session, request, actorSheet);

  const actionSession = withGrabCheckConditions(
    encounter,
    session,
    actorId,
    "pericia",
  );
  let offense: CheckModifier[];
  if (method === "agile-ground" || method === "agile-flight") {
    const restriction = projectEncounterGrabMovement(
      encounter,
      session,
      actorId,
    );
    if (restriction === "immobile")
      throw new Error("O personagem não pode usar seu movimento para fintar.");
    const mode = method === "agile-flight" ? "flight" : "ground";
    const active = listChargeMovementModes(actorSheet, {
      session,
      participantId: actorId,
      suppressions: encounter.nullifySuppressions,
    }).find((item) => item.mode === mode);
    if (!active)
      throw new Error(
        "Esta forma de movimento não está disponível para a finta.",
      );
    offense = [
      {
        label: "Graduação de movimento",
        value: active.rank - (restriction === "hindered" ? 1 : 0),
      },
      ...collectTemporaryModifiers(actionSession, actorId, "pericia"),
    ];
  } else {
    const chosen =
      method === "agile-acrobatics"
        ? ACROBATICS
        : method === "startle"
          ? INTIMIDATION
          : DECEPTION;
    offense = [...modifiers(chosen, actorSheet, actorId, actionSession)];
  }
  const after = applyEncounterEvent(
    encounter,
    {
      type: "spend-action",
      participantId: actorId,
      actionType: "standard",
      actionNature: agile ? "physical" : "mental",
    },
    session,
  ).state;
  const base = {
    actorId,
    targetId,
    round: encounter.round,
    ...(request.method ? { method } : {}),
    ...(request.redirectTrick === true ? { redirectTrick: true as const } : {}),
  };
  if (
    getSessionAwareness(session, targetId) === "unaware" ||
    (method === "deception" &&
      (["INT", "PRO", "PRE"] as const).some(
        (ability) =>
          getSessionCheckRestriction(session, targetId, ability) ===
          "automatic-failure",
      ))
  )
    return {
      encounter: after,
      summary: { ...base, outcome: "blocked" as const },
    };

  const defensiveCheckSession = withGrabCheckConditions(
    encounter,
    session,
    targetId,
    "pericia",
  );
  const choices: {
    id: FeintSkill | "VONTADE";
    label: string;
    kind: "defesa" | "pericia";
    modifiers: readonly CheckModifier[];
  }[] = [];
  const pushSkill = (
    id: FeintSkill,
    label: string,
    ability: "AGI" | "PRO" | "PRE",
  ) => {
    if (
      getSessionCheckRestriction(session, targetId, ability) !==
      "automatic-failure"
    )
      choices.push({
        id,
        label,
        kind: "pericia",
        modifiers: modifiers(id, targetSheet, targetId, defensiveCheckSession),
      });
  };
  if (method === "deception") pushSkill(DECEPTION, "Enganação", "PRE");
  if (agile && canUseAcrobatics(targetSheet, session, targetId))
    pushSkill(ACROBATICS, "Acrobacia", "AGI");
  if (method === "startle") {
    pushSkill(INTIMIDATION, "Intimidação", "PRE");
    if (
      getSessionCheckRestriction(session, targetId, "PRO") !==
        "automatic-failure" &&
      getSessionCheckRestriction(session, targetId, "INT") !==
        "automatic-failure"
    ) {
      const will = projectCharacterDefenses({
        attributes: targetSheet.attributes,
        defenses: targetSheet.defenses,
        session,
        participantId: targetId,
      }).vontade.total;
      choices.push({
        id: "VONTADE",
        label: "Vontade",
        kind: "defesa",
        modifiers: [
          { label: "Vontade", value: will },
          ...collectTemporaryModifiers(session, targetId, "defesa"),
        ],
      });
    }
  }
  pushSkill(INSIGHT, "Intuição", "PRO");
  if (!choices.length)
    return { encounter: after, summary: { ...base, outcome: "blocked" } };
  const total = (items: readonly CheckModifier[]) =>
    items.reduce((sum, modifier) => sum + modifier.value, 0);
  const resistance = choices.reduce((best, candidate) =>
    total(candidate.modifiers) > total(best.modifiers) ? candidate : best,
  );
  const intellect = getSessionAbilityRankProjection(session, targetId, "INT");
  const intellectRank =
    intellect.status === "known"
      ? intellect.effectiveRank
      : targetSheet.attributes.find((attribute) => attribute.id === "INT")
          ?.value;
  if (intellectRank === -5)
    offense.push({ label: "Intelecto do alvo", value: -5 });
  const result = resolveOpposedCheck(
    {
      first: {
        kind: "pericia",
        label: "Fintar",
        modifiers: offense,
      },
      second: {
        kind: resistance.kind,
        label: resistance.label,
        modifiers: resistance.modifiers,
      },
    },
    roll,
  );
  if (!result.first.request.rollSource) observeOwnCheck?.(result.first.request.d20);
  const totals = {
    ...base,
    opposeWith: resistance.id,
    checkTotal: result.first.total,
    resistanceTotal: result.second.total,
  } as const;
  if (request.redirectTrick === true) {
    if (result.winner === "first")
      return {
        encounter: recordRedirectTrick(after, actorId, targetId, "ready"),
        summary: { ...totals, outcome: "success" },
      };
    const backfired = result.second.total - result.first.total >= 5;
    return {
      encounter: backfired
        ? recordRedirectTrick(after, actorId, targetId, "backfired")
        : after,
      summary: {
        ...totals,
        outcome: "failed",
        ...(backfired ? { backfired: true } : {}),
      },
    };
  }
  if (result.winner !== "first")
    return {
      encounter: after,
      summary: { ...totals, outcome: "failed" as const },
    };
  const expiresAfterRound = encounter.round + 1;
  if (beneficiaries !== undefined) {
    return {
      encounter: grantEncounterSetUpFeints(
        after,
        actorId,
        targetId,
        beneficiaries,
        expiresAfterRound,
      ),
      summary: {
        ...totals,
        outcome: "success",
        expiresAfterRound,
        setUpAllyIds: beneficiaries,
      },
    };
  }

  return {
    encounter: {
      ...after,
      participants: {
        ...after.participants,
        [actorId]: {
          ...after.participants[actorId],
          feintManeuver: { targetId, expiresAfterRound },
        },
      },
    },
    summary: { ...totals, outcome: "success" as const, expiresAfterRound },
  };
}
