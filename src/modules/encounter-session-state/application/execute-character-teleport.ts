import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  isValidEncounterPosition,
  isLineOfEffectBlocked,
  type EncounterEventCommand,
  type EncounterState,
} from "@/modules/encounter-state";
import { getPowerEffectProfile } from "@/modules/powers";
import {
  applySessionEvent,
  getSessionActionRestriction,
  isHinderedCondition,
  isImmobileCondition,
  isProneCondition,
  type SessionState,
} from "@/modules/session-state";

type TeleportCommand = Extract<EncounterEventCommand, { type: "teleport" }>;

// Handbook pp. 11 and 183: maximum distance rank equals effect rank.
const mile = 5_280;
const TELEPORT_FEET = [
  30,
  60,
  120,
  250,
  500,
  900,
  1_800,
  2_640,
  ...[
    1, 2, 4, 8, 16, 30, 60, 120, 250, 500, 1_000, 2_000, 4_000, 8_000, 16_000,
    32_000, 64_000, 125_000, 250_000, 500_000, 1_000_000, 2_000_000, 4_000_000,
  ].map((miles) => miles * mile),
];

function getSupportedTeleportFeet(
  character: Pick<CharacterDocument, "powers" | "assets">,
  extended: boolean,
  separationSquared: bigint,
) {
  let best: { maxFeet: number; easy: boolean } | undefined;
  let easyInRange: { maxFeet: number; easy: true } | undefined;
  for (const power of character.powers) {
    if (
      power.effects.length !== 1 ||
      power.effects[0]?.id !== "teleporte" ||
      power.alternatives?.length ||
      power.primaryArrangementName !== undefined ||
      character.assets?.some((asset) =>
        asset.linkedPowerIds?.includes(power.id),
      )
    )
      continue;

    const modifierIds = power.modifiers.map((modifier) => modifier.modifierId);
    if (new Set(modifierIds).size !== modifierIds.length ||
        power.modifiers.some((modifier) =>
          (modifier.modifierId !== "teleporte-estendido" && modifier.modifierId !== "teleporte-facil") ||
          !(modifier.appliesTo ?? modifier.modifier.appliesTo)?.includes("teleporte") ||
          Object.entries(modifier.options ?? {}).some(([key, value]) => key !== "rank" || value !== 1))) continue;
    const canExtend = modifierIds.includes("teleporte-estendido");
    const easy = modifierIds.includes("teleporte-facil");
    if ((extended || easy) && !canExtend) continue;

    const options = power.effectOptions;
    if (
      options &&
      (Object.keys(options).some((key) => key !== "teleporte") ||
        Object.keys(options.teleporte ?? {}).some((key) => key !== "rank"))
    )
      continue;
    try {
      const profile = getPowerEffectProfile(power, "teleporte");
      const distanceRank = profile.rank + (extended ? 8 : 0);
      if (
        profile.action === "movimento" &&
        profile.range === "graduacao" &&
        profile.duration === "instantaneo" &&
        Number.isSafeInteger(profile.rank) &&
        profile.rank > 0 &&
        distanceRank < TELEPORT_FEET.length
      ) {
        const maxFeet = TELEPORT_FEET[distanceRank];
        if (!best || maxFeet > best.maxFeet || (maxFeet === best.maxFeet && easy)) best = { maxFeet, easy };
        if (extended && easy && separationSquared <= BigInt(maxFeet) ** BigInt(2) &&
          (!easyInRange || easyInRange.maxFeet < maxFeet)) easyInRange = { maxFeet, easy: true };
      }
    } catch {
      // Unsupported or corrupt sheet data is not a usable power profile.
    }
  }
  return easyInRange ?? best;
}

export function resolveCharacterTeleport(
  encounter: EncounterState,
  session: SessionState | undefined,
  event: TeleportCommand,
  character: Pick<CharacterDocument, "id" | "userId" | "powers" | "assets">,
): { encounter: EncounterState; session: SessionState } {
  const { participantId, position } = event;
  const extended = event.mode === "extended";
  const actor = encounter.participants[participantId];
  const combatant = session?.participants[participantId];
  if (
    !encounter.started ||
    encounter.activeParticipantId !== participantId ||
    !actor?.characterId ||
    actor.kind === "object" ||
    actor.vehicleProfile ||
    actor.ridingVehicleParticipantId ||
    !combatant ||
    combatant.kind === "object" ||
    !session ||
    actor.characterId !== character.id ||
    getEncounterParticipantUserId(actor) !== character.userId
  ) {
    throw new Error(
      "Teleporte exige o personagem vinculado, em seu próprio turno e fora de veículo.",
    );
  }
  if (
    ["stunned", "dazed"].includes(
      getSessionActionRestriction(session, participantId),
    ) ||
    combatant.conditions.some(({ conditionId, components }) =>
      [conditionId, ...components].some(
        (id) =>
          isImmobileCondition(id) ||
          isProneCondition(id) ||
          isHinderedCondition(id) ||
          [
            "entranced",
            "transe",
            "em-transe",
            "compelled",
            "compulsao",
            "controlled",
            "controlado",
          ].includes(id),
      ),
    )
  ) {
    throw new Error(
      "O estado atual não permite executar este Teleporte simples.",
    );
  }
  if (
    event.gmConfirmedTeleportDestination !== true ||
    !isValidEncounterPosition(actor.position) ||
    !isValidEncounterPosition(position)
  ) {
    throw new Error(
      "O mestre deve confirmar um destino livre, bem conhecido ou percebido com precisão.",
    );
  }
  const dx = BigInt(position.x) - BigInt(actor.position.x);
  const dy = BigInt(position.y) - BigInt(actor.position.y);
  const squared = dx * dx + dy * dy;
  const selected = getSupportedTeleportFeet(character, extended, squared);
  if (!selected)
    throw new Error(extended ? "A ficha não possui Teleporte Estendido independente." : "A ficha não possui Teleporte simples independente.");
  const { maxFeet, easy } = selected;
  if (squared === BigInt(0) || squared > BigInt(maxFeet) ** BigInt(2)) {
    throw new Error(
      `O destino deve estar a mais de 0 e até ${maxFeet} pés da origem.`,
    );
  }
  // Teleport does not traverse the space between endpoints. Validate only
  // occupation and solid map segments at the destination itself.
  if (
    Object.values(encounter.participants).some(
      (other) =>
        other.id !== participantId &&
        other.position?.x === position.x &&
        other.position.y === position.y,
    ) ||
    isLineOfEffectBlocked(position, position, encounter.lineOfEffectBlockers)
  ) {
    throw new Error("O destino está ocupado ou coincide com uma barreira.");
  }
  const action = applyEncounterEvent(
    encounter,
    {
      type: "spend-action",
      participantId,
      // Two move actions on this turn use its move plus the standard converted to movement.
      actionType: extended ? "full" : "move",
      actionNature: "physical",
    },
    session,
  );
  const moved = applyEncounterEvent(action.state, { type: "set-position", participantId, position }).state;
  if (!extended || easy) return { encounter: moved, session };
  const next = (["dazed", "vulnerable"] as const).reduce((active, conditionId) =>
    applySessionEvent(active, {
      type: "apply-condition", condition: {
        id: "extended-teleport:" + encounter.round + ":" + participantId + ":" + conditionId,
        participantId, conditionId, label: conditionId === "dazed" ? "Pasmo (Teleporte Estendido)" : "Vulnerável (Teleporte Estendido)",
        source: "extended-teleport", components: [conditionId],
      },
    }).state, session);
  return { encounter: moved, session: next };
}

/** Existing state-only consumers use this wrapper for basic Teleport. */
export function executeCharacterTeleport(
  encounter: EncounterState, session: SessionState | undefined, event: TeleportCommand,
  character: Pick<CharacterDocument, "id" | "userId" | "powers" | "assets">,
): EncounterState {
  if (event.mode === "extended") throw new Error("Teleporte Estendido exige persistência da sessão.");
  return resolveCharacterTeleport(encounter, session, event, character).encounter;
}

export function expireExtendedTeleportOnIncomingTurn(session: SessionState, participantId: string): SessionState {
  const conditions = session.participants[participantId]?.conditions ?? [];
  return conditions.reduce((next, condition) => condition.source !== "extended-teleport" ? next
    : applySessionEvent(next, { type: "remove-condition", participantId, conditionInstanceId: condition.id }).state, session);
}
