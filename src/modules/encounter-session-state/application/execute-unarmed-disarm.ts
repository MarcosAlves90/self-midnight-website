import { consumeEncounterFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import { resolveMaintainedAimBonus } from "./aim-attack-circumstance";
import { getEncounterManeuverDefenseFlags } from "./maneuver-defense-flags";
import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import { assertEncounterActionAllowed } from "@/modules/combat-actions/domain/consume-encounter-action";
import type { D20Roller } from "@/modules/check-resolution";
import { resolveOpposedCheck } from "@/modules/check-resolution";
import {
  createCharacterDefenseTarget,
  resolveAttack,
} from "@/modules/combat-resolution";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  isLineOfEffectBlocked,
  isValidEncounterPosition,
  type EncounterEventCommand,
  type EncounterState,
} from "@/modules/encounter-state";
import {
  collectSessionAttackModifiers,
  collectTemporaryModifiers,
  consumeTemporaryModifiersForCheck,
  getSessionActionRestriction,
  getSessionCheckRestriction,
  getWeakenedTraitPoints,
  type SessionState,
} from "@/modules/session-state";
import { getWeakenedAbilityRankLoss } from "@/modules/session-state/domain/weakened-ability-rank-loss";
import { checkDirectDamageRange } from "./check-direct-damage-range";

type DisarmCommand = Extract<EncounterEventCommand, { type: "disarm-unarmed" }>;
const UNARMED_LABELS = new Set([
  "desarmado",
  "ataque desarmado",
  "unarmed",
  "unarmed attack",
]);

function own<T>(
  record: Readonly<Record<string, T>>,
  id: string,
): T | undefined {
  return Object.prototype.hasOwnProperty.call(record, id)
    ? record[id]
    : undefined;
}

export function getUnarmedDisarmTarget(
  encounter: EncounterState,
  event: DisarmCommand,
) {
  const actor = own(encounter.participants, event.participantId);
  const object = own(encounter.participants, event.objectId);
  const holder = object?.heldByParticipantId
    ? own(encounter.participants, object.heldByParticipantId)
    : undefined;
  if (!encounter.started || encounter.activeParticipantId !== actor?.id) {
    throw new Error("Desarmar exige o turno ativo do atacante.");
  }
  if (
    !actor?.characterId ||
    actor.kind === "object" ||
    object?.kind !== "object" ||
    !holder?.characterId ||
    holder.kind === "object" ||
    actor.id === holder.id ||
    event.heldConfirmed !== true ||
    ("objectAttachment" in object && object.objectAttachment === "worn")
  )
    throw new Error(
      "Selecione um objeto confirmado na mão de outro personagem.",
    );
  return { actor, holder, object };
}

function ability(
  character: CharacterDocument,
  session: SessionState,
  id: string,
  trait: "FOR" | "LUT",
): number {
  const base = character.attributes.find(({ id }) => id === trait)?.value;
  if (base === undefined || !Number.isSafeInteger(base)) {
    throw new Error("A ficha precisa de uma graduação de habilidade válida.");
  }
  return (
    base -
    getWeakenedAbilityRankLoss(getWeakenedTraitPoints(session, id, trait))
  );
}

export function unarmedSkill(
  character: CharacterDocument,
  session: SessionState,
  participantId: string,
): number {
  const bonus = character.skills.flatMap((skill) => {
    if (
      skill.parentId !== "COMBATE_CORPO_A_CORPO" ||
      skill.isTemplate === true ||
      !UNARMED_LABELS.has(
        skill.specialization?.trim().toLocaleLowerCase("pt-BR") ?? "",
      )
    )
      return [];
    const ranks = skill.value ?? 0;
    const others = skill.others ?? 0;
    if (!Number.isSafeInteger(ranks) || !Number.isSafeInteger(others)) {
      throw new Error("A especialização desarmada tem graduação inválida.");
    }
    return [
      ranks + others - getWeakenedTraitPoints(session, participantId, skill.id),
    ];
  });
  return bonus.length > 0 ? Math.max(...bonus) : 0;
}

export function executeUnarmedDisarm(
  encounter: EncounterState,
  session: SessionState,
  event: DisarmCommand,
  actorCharacter: CharacterDocument,
  holderCharacter: CharacterDocument,
  rollD20: D20Roller,
) {
  const { actor, holder, object } = getUnarmedDisarmTarget(encounter, event);
  for (const [participant, sheet] of [
    [actor, actorCharacter],
    [holder, holderCharacter],
  ] as const) {
    if (
      !own(session.participants, participant.id) ||
      participant.characterId !== sheet.id ||
      getEncounterParticipantUserId(participant) !== sheet.userId ||
      participant.vehicleAssetId !== undefined ||
      participant.ridingVehicleParticipantId !== undefined
    )
      throw new Error(
        "O desarme exige duas fichas vinculadas e fora de veículos.",
      );
    if (
      getSessionCheckRestriction(session, participant.id, "FOR") ===
      "automatic-failure"
    ) {
      throw new Error(
        "O desarme simples exige Força utilizável dos dois personagens.",
      );
    }
  }
  if (
    actor.powerAttackManeuver !== undefined ||
    getSessionCheckRestriction(session, actor.id, "LUT") === "automatic-failure"
  )
    throw new Error(
      "O desarme simples não suporta a manobra ou condição ativa.",
    );
  const range = checkDirectDamageRange(actor.position, holder.position, {
    range: "close",
    rank: 0,
  });
  if (!range.eligible) throw new Error(range.message);
  if (
    !isValidEncounterPosition(actor.position) ||
    !isValidEncounterPosition(holder.position) ||
    isLineOfEffectBlocked(
      actor.position,
      holder.position,
      encounter.lineOfEffectBlockers,
    )
  )
    throw new Error("A linha de efeito está bloqueada.");
  const restriction = getSessionActionRestriction(session, actor.id);
  assertEncounterActionAllowed(
    encounter,
    actor.id,
    "standard",
    session,
    undefined,
    "physical",
  );
  const spent = applyEncounterEvent(
    consumeEncounterFeint(encounter, actor.id),
    {
      type: "spend-action",
      participantId: actor.id,
      actionType: restriction === "dazed" ? "full" : "standard",
      actionNature: "physical",
    },
    session,
  ).state;

  const aim = resolveMaintainedAimBonus(encounter, actor.id, holder.id, "close", actorCharacter.advantages);
  const targetDefense = createCharacterDefenseTarget({
    character: holderCharacter,
    defense: "aparar",
    session,
    participantId: holder.id,
    ...getEncounterManeuverDefenseFlags(encounter, actor.id, holder.id),
  });
  const improved = hasPositiveAdvantage(
    actorCharacter.advantages,
    "desarme_aprimorado",
  );
  const aid = consumeTemporaryModifiersForCheck(
    session,
    actor.id,
    "ataque",
    [holder.id],
    "aid",
  );
  const damage = ability(actorCharacter, session, actor.id, "FOR");
  const strength = ability(holderCharacter, session, holder.id, "FOR");
  const attack = resolveAttack(
    {
      attackerId: actor.id,
      targetId: holder.id,
      effectId: "disarm-unarmed",
      checkTrait: "fighting",
      targetDefense,
      modifiers: [
        ...(aim ? [aim] : []),
        {
          label: "Luta",
          value: ability(actorCharacter, session, actor.id, "LUT"),
        },
        {
          label: "Combate corpo a corpo desarmado",
          value: unarmedSkill(actorCharacter, session, actor.id),
        },
        { label: "Desarmar", value: improved ? 0 : -2 },
        ...collectSessionAttackModifiers(session, {
          attackerId: actor.id,
          targetId: holder.id,
          range: "close",
          checkTrait: "fighting",
        }),
        ...aid.modifiers,
      ],
    },
    rollD20,
  );
  const opposition =
    attack.outcome === "hit"
      ? resolveOpposedCheck(
          {
            first: {
              label: "Dano desarmado",
              kind: "pericia",
              modifiers: [
                { label: "Força", value: damage },
                ...collectTemporaryModifiers(
                  aid.state,
                  actor.id,
                  "pericia",
                  undefined,
                ),
              ],
            },
            second: {
              label: "Força do defensor",
              kind: "pericia",
              modifiers: [
                { label: "Força", value: strength },
                ...collectTemporaryModifiers(
                  aid.state,
                  holder.id,
                  "pericia",
                  undefined,
                ),
              ],
            },
          },
          rollD20,
        )
      : undefined;

  const outcome =
    opposition === undefined
      ? "miss"
      : opposition.winner !== "first"
        ? "retained"
        : event.catchOnSuccess
          ? "caught"
          : "dropped";
  const summary = {
    actorId: actor.id,
    holderId: holder.id,
    objectId: object.id,
    round: encounter.round,
    attackTotal: attack.check.total,
    attackDifficulty: targetDefense.value,
    ...(opposition === undefined
      ? {}
      : {
          opposedDamage: opposition.first.total,
          opposedStrength: opposition.second.total,
        }),
    outcome,
  } as const;
  const item = { ...object };
  delete item.heldByParticipantId;
  if ("objectAttachment" in item) delete item.objectAttachment;
  const movedObject =
    outcome === "caught"
      ? {
          ...item,
          heldByParticipantId: actor.id,
          position: actor.position,
        }
      : { ...item, position: holder.position };
  return {
    encounter: {
      ...spent,
      ...(outcome === "caught" || outcome === "dropped"
        ? {
            participants: { ...spent.participants, [object.id]: movedObject },
          }
        : {}),
      lastDisarm: summary,
    },
    session: aid.state,
    summary,
  };
}
