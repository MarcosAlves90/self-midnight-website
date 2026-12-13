import { getEnhancedTraitRank } from "@/modules/power-uses/domain/enhanced-trait-session";
import { getSessionPersonalSizeProjection } from "@/modules/power-uses/domain/personal-size-session";
import { getDefendedWeaponWindow } from "@/modules/encounter-state/domain/defended-weapon-window";
import { arePositionsAdjacent } from "@/modules/encounter-state/domain/area-geometry";
import { assertSessionActionAllowed } from "@/modules/session-state/domain/session-action-restriction";
import { consumeEncounterFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import { resolveMaintainedAimBonus } from "./aim-attack-circumstance";
import { getEncounterManeuverDefenseFlags } from "./maneuver-defense-flags";
import type { CharacterDocument } from "@/lib/types/character";
import { hasPositiveAdvantage } from "@/modules/advantages";
import { assertEncounterActionAllowed } from "@/modules/combat-actions/domain/consume-encounter-action";
import type { D20Roller } from "@/modules/check-resolution";
import { resolveOpposedCheck } from "@/modules/check-resolution";
import { retryOpposedDefense } from "@/modules/advantages/domain/second-chance-opposed";
import { allowsEncounterSecondChance } from "@/modules/encounter-state/domain/second-chance-approvals";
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
import {
  getDisarmAttackPenalty,
  listReadyDisarmWeapons,
} from "./disarm-weapon";
import { withGrabCheckConditions } from "./grab-check-conditions";
import { checkDirectDamageRange } from "./check-direct-damage-range";

type DisarmCommand = Extract<
  EncounterEventCommand,
  { type: "disarm-unarmed" | "disarm-weapon" | "counter-disarm" }
>;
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
  isWeaponBind = false,
) {
  const actor = own(encounter.participants, event.participantId);
  const object = own(encounter.participants, event.objectId);
  const holder = object?.heldByParticipantId
    ? own(encounter.participants, object.heldByParticipantId)
    : undefined;
  if (event.type === "counter-disarm") {
    const pending = encounter.pendingDisarmCounter;
    if (
      !encounter.started ||
      !pending ||
      pending.defenderId !== event.participantId ||
      pending.weaponObjectId !== event.objectId ||
      pending.attackerId !== holder?.id ||
      (pending.activeParticipantId ?? pending.attackerId) !== encounter.activeParticipantId ||
      pending.allowedVersion !== event.expectedVersion ||
      pending.round !== encounter.round
    )
      throw new Error(
        "A janela do contradesarme já passou ou não corresponde à arma.",
      );
  } else if (
    !encounter.started ||
    (!isWeaponBind && encounter.activeParticipantId !== actor?.id)
  ) {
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
  trait: "FOR" | "LUT" | "DES",
): number {
  const base = character.attributes.find(({ id }) => id === trait)?.value;
  if (base === undefined || !Number.isSafeInteger(base)) {
    throw new Error("A ficha precisa de uma graduação de habilidade válida.");
  }
  return (
    base + (trait === "FOR" ? (getSessionPersonalSizeProjection(session, id)?.strength ?? 0) + getEnhancedTraitRank(session, id, "ability", "FOR") : 0) -
    getWeakenedAbilityRankLoss(getWeakenedTraitPoints(session, id, trait))
  );
}

export function unarmedSkill(
  character: Pick<CharacterDocument, "skills">,
  session: SessionState | undefined,
  participantId: string,
  projection: "purchased" | "effective" = "effective",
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
    const enhancement = session ? getEnhancedTraitRank(session, participantId, "skill", skill.id) : 0;
    const weakened = session && projection === "effective" ? getWeakenedTraitPoints(session, participantId, skill.id) : 0;
    return [ranks + others + enhancement - weakened];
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
  isWeaponBind = false,
  observeOwnFace?: (face: number) => void,
) {
  if (isWeaponBind) {
    const verified = getDefendedWeaponWindow(encounter, event.participantId, event.expectedVersion);
    if (!verified || verified.objectId !== event.objectId || event.type === "counter-disarm" ||
      !hasPositiveAdvantage(actorCharacter.advantages, "travar_arma"))
      throw new Error("Não há uma defesa recente que permita Travar Arma.");
  }
  const { actor, holder, object } = getUnarmedDisarmTarget(encounter, event, isWeaponBind);
  const weapon =
    event.type === "disarm-weapon"
      ? listReadyDisarmWeapons(session, actor.id).find(
          ({ id }) => id === event.weaponAssetId,
        )
      : undefined;
  if (event.type === "disarm-weapon" && !weapon)
    throw new Error("A arma não está empunhada ou disponível para o desarme.");
  const attackRange: "close" | "ranged" =
    weapon?.profile.category === "ranged" ? "ranged" : "close";
  const trait = attackRange === "close" ? "LUT" : "DES";
  const weaponToken =
    event.type === "disarm-weapon" && event.weaponObjectId
      ? own(encounter.participants, event.weaponObjectId)
      : undefined;
  const knowsImprovedDisarm = hasPositiveAdvantage(
    actorCharacter.advantages,
    "desarme_aprimorado",
  );
  if (
    weapon &&
    attackRange === "close" &&
    !knowsImprovedDisarm &&
    (!weaponToken ||
      weaponToken.kind !== "object" ||
      weaponToken.heldByParticipantId !== actor.id ||
      weaponToken.objectAttachment === "worn" ||
      weaponToken.label.trim().toLocaleLowerCase("pt-BR") !==
        weapon.name.trim().toLocaleLowerCase("pt-BR"))
  )
    throw new Error(
      "Vincule o objeto da arma corpo a corpo atualmente na sua mão para permitir a reação.",
    );
  if (
    event.type === "disarm-weapon" &&
    event.weaponObjectId &&
    attackRange !== "close"
  )
    throw new Error("Uma arma à distância não abre contradesarme.");
  const checkTrait =
    attackRange === "close" ? ("fighting" as const) : undefined;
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
      (participant.id === holder.id ||
        !weapon ||
        weapon.profile.effect.strengthBased) &&
      getSessionCheckRestriction(session, participant.id, "FOR") ===
        "automatic-failure"
    ) {
      throw new Error(
        "O desarme simples exige Força utilizável dos dois personagens.",
      );
    }
  }
  if (event.type === "counter-disarm") {
    assertSessionActionAllowed(session, actor.id, "reaction", "physical");
    return resolveCounterDisarm(
      encounter,
      session,
      actor,
      holder,
      object,
      actorCharacter,
      holderCharacter,
      rollD20,
      observeOwnFace,
    );
  }
  if (
    actor.powerAttackManeuver !== undefined ||
    getSessionCheckRestriction(session, actor.id, trait) === "automatic-failure"
  )
    throw new Error(
      "O desarme simples não suporta a manobra ou condição ativa.",
    );
  const range = checkDirectDamageRange(actor.position, holder.position, {
    range: attackRange,
    rank: weapon?.profile.effect.rank ?? 0,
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
  let spent = consumeEncounterFeint(encounter, actor.id, holder.id);
  if (isWeaponBind) {
    assertSessionActionAllowed(session, actor.id, "reaction", "physical");
    const { aimManeuver: _aim, ...participant } = spent.participants[actor.id];
    spent = { ...spent, participants: { ...spent.participants, [actor.id]: participant } };
  } else {
    assertEncounterActionAllowed(encounter, actor.id, "standard", session, undefined, "physical");
    spent = applyEncounterEvent(
      spent,
      { type: "spend-action", participantId: actor.id, actionType: "standard", actionNature: "physical" },
      session,
    ).state;
  }

  const aim = resolveMaintainedAimBonus(
    encounter,
    actor.id,
    holder.id,
    attackRange,
    actorCharacter.advantages,
  );
  const targetDefense = createCharacterDefenseTarget({
    character: holderCharacter,
    defense: attackRange === "close" ? "aparar" : "esquiva",
    session,
    participantId: holder.id,
    ...getEncounterManeuverDefenseFlags(encounter, actor.id, holder.id),
  });
  const improved = knowsImprovedDisarm;
  const aid = consumeTemporaryModifiersForCheck(
    session,
    actor.id,
    "ataque",
    [holder.id],
    "aid",
  );
  const damage = weapon
    ? weapon.profile.effect.rank +
      (weapon.profile.effect.strengthBased
        ? ability(actorCharacter, session, actor.id, "FOR")
        : 0)
    : ability(actorCharacter, session, actor.id, "FOR");
  const attackRank = actorCharacter.attributes.find(
    ({ id }) => id === trait,
  )?.value;
  if (!Number.isSafeInteger(attackRank) || attackRank === undefined)
    throw new Error("A ficha não tem graduação válida para este ataque.");
  const specialization = weapon
    ? weaponSpecialization(
        actorCharacter,
        session,
        actor.id,
        weapon.name,
        attackRange,
      )
    : unarmedSkill(actorCharacter, session, actor.id);
  const strength = ability(holderCharacter, session, holder.id, "FOR");
  const attack = resolveAttack(
    {
      attackerId: actor.id,
      targetId: holder.id,
      effectId: event.type,
      ...(checkTrait ? { checkTrait } : {}),
      targetDefense,
      modifiers: [
        ...(aim ? [aim] : []),
        {
          label: trait === "LUT" ? "Luta" : "Destreza",
          value: attackRank,
        },
        {
          label: weapon
            ? "Especialização da arma"
            : "Combate corpo a corpo desarmado",
          value: specialization,
        },
        {
          label: "Desarmar",
          value: getDisarmAttackPenalty(attackRange, improved),
        },
        ...(weapon?.damagePenalty ? [{ label: "Equipamento danificado", value: weapon.damagePenalty }] : []),
        ...(range.attackPenalty
          ? [{ label: "Alcance", value: range.attackPenalty }]
          : []),
        ...collectSessionAttackModifiers(
          withGrabCheckConditions(
            encounter,
            session,
            actor.id,
            "ataque",
            checkTrait,
          ),
          {
            attackerId: actor.id,
            targetId: holder.id,
            range: attackRange,
            adjacent: arePositionsAdjacent(actor.position, holder.position),
            ...(checkTrait ? { checkTrait } : {}),
          },
        ),
        ...aid.modifiers,
      ],
    },
    rollD20,
  );
  if (!attack.request.attackRollSource && !attack.check.request.rollSource)
    observeOwnFace?.(attack.check.request.d20);
  const initialOpposition =
    attack.outcome === "hit"
      ? resolveOpposedCheck(
          {
            first: {
              label: weapon ? "Dano da arma" : "Dano desarmado",
              kind: "pericia",
              modifiers: [
                { label: weapon ? "Efeito Dano" : "Força", value: damage },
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

  if (initialOpposition && !initialOpposition.first.request.rollSource)
    observeOwnFace?.(initialOpposition.first.request.d20);
  const opposition = initialOpposition && retryOpposedDefense(
    initialOpposition,
    allowsEncounterSecondChance(encounter, holder.id, holderCharacter, { kind: "maneuver", maneuver: "disarm" }),
    rollD20,
  );
  const outcome =
    opposition === undefined
      ? "miss"
      : opposition.winner !== "first"
        ? "retained"
        : event.type === "disarm-unarmed" && event.catchOnSuccess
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
    ...(weapon ? { weaponLabel: weapon.name, attackRange } : {}),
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
  const nextState = { ...spent };
  delete nextState.pendingDisarmCounter;
  if (
    event.type === "disarm-weapon" &&
    weapon &&
    attackRange === "close" &&
    !improved &&
    weaponToken &&
    outcome === "retained"
  ) {
    nextState.pendingDisarmCounter = {
      attackerId: actor.id,
      defenderId: holder.id,
      weaponAssetId: weapon.id,
      weaponObjectId: weaponToken.id,
      round: encounter.round,
      allowedVersion: event.expectedVersion + 1,
      ...(isWeaponBind && encounter.activeParticipantId ? { activeParticipantId: encounter.activeParticipantId } : {}),
    };
  }
  return {
    encounter: {
      ...nextState,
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

export function weaponSpecialization(
  character: CharacterDocument,
  session: SessionState | undefined,
  participantId: string,
  name: string,
  range: "close" | "ranged",
) {
  const parentId =
    range === "close" ? "COMBATE_CORPO_A_CORPO" : "COMBATE_DISTANCIA";
  const normalize = (value: string) => value.trim().toLocaleLowerCase("pt-BR");
  const matches = character.skills.filter(
    (skill) =>
      skill.parentId === parentId &&
      !skill.isTemplate &&
      normalize(skill.specialization ?? "") === normalize(name),
  );
  if (matches.length === 0) return 0;
  return Math.max(
    ...matches.map((skill) => {
      const ranks = skill.value ?? 0;
      const other = skill.others ?? 0;
      if (!Number.isSafeInteger(ranks) || !Number.isSafeInteger(other))
        throw new Error("A especialização da arma é inválida.");
      return (
        ranks + other - (session ? getWeakenedTraitPoints(session, participantId, skill.id) : 0)
      );
    }),
  );
}

function resolveCounterDisarm(
  encounter: EncounterState,
  session: SessionState,
  actor: EncounterState["participants"][string],
  holder: EncounterState["participants"][string],
  object: EncounterState["participants"][string],
  actorCharacter: CharacterDocument,
  holderCharacter: CharacterDocument,
  roll: D20Roller,
  observeOwnFace?: (face: number) => void,
): {
  encounter: EncounterState;
  session: SessionState;
  summary: NonNullable<EncounterState["lastDisarm"]>;
} {
  const pending = encounter.pendingDisarmCounter!;
  if (
    !listReadyDisarmWeapons(session, holder.id).some(
      (weapon) => weapon.id === pending.weaponAssetId,
    )
  )
    throw new Error("A arma do desarme já não está disponível.");
  const initial = resolveOpposedCheck(
    {
      first: {
        kind: "pericia",
        label: "Dano do contradesarme",
        modifiers: [
          {
            label: "Força",
            value: ability(actorCharacter, session, actor.id, "FOR"),
          },
          ...collectTemporaryModifiers(session, actor.id, "pericia", undefined),
        ],
      },
      second: {
        kind: "pericia",
        label: "Força do defensor",
        modifiers: [
          {
            label: "Força",
            value: ability(holderCharacter, session, holder.id, "FOR"),
          },
          ...collectTemporaryModifiers(
            session,
            holder.id,
            "pericia",
            undefined,
          ),
        ],
      },
    },
    roll,
  );
  if (!initial.first.request.rollSource) observeOwnFace?.(initial.first.request.d20);
  const opposed = retryOpposedDefense(
    initial,
    allowsEncounterSecondChance(encounter, holder.id, holderCharacter, { kind: "maneuver", maneuver: "disarm" }),
    roll,
  );
  const dropped = opposed.winner === "first";
  const next = { ...encounter };
  delete next.pendingDisarmCounter;
  const summary = {
    actorId: actor.id,
    holderId: holder.id,
    objectId: object.id,
    round: encounter.round,
    attackTotal: opposed.first.total,
    attackDifficulty: opposed.second.total,
    opposedDamage: opposed.first.total,
    opposedStrength: opposed.second.total,
    outcome: dropped ? ("dropped" as const) : ("retained" as const),
    wasCounter: true as const,
  };
  if (!dropped)
    return { encounter: { ...next, lastDisarm: summary }, session, summary };
  const item = {
    ...object,
    ...(holder.position ? { position: holder.position } : {}),
  };
  delete item.heldByParticipantId;
  delete item.objectAttachment;
  const entry = session.participants[holder.id];
  const filterWeapon = (ids: readonly string[] | undefined) =>
    (ids ?? []).filter((id) => id !== pending.weaponAssetId);
  return {
    encounter: {
      ...next,
      participants: { ...next.participants, [object.id]: item },
      lastDisarm: summary,
    },
    session: {
      ...session,
      participants: {
        ...session.participants,
        [holder.id]: {
          ...entry,
          onHandAssetIds: filterWeapon(entry.onHandAssetIds),
          sessionEquipment: {
            ...entry.sessionEquipment,
            readyWeaponIds: filterWeapon(
              entry.sessionEquipment?.readyWeaponIds,
            ),
            stowedWeaponIds: [
              ...new Set([
                ...(entry.sessionEquipment?.stowedWeaponIds ?? []),
                pending.weaponAssetId,
              ]),
            ],
          },
        },
      },
    },
    summary,
  };
}
