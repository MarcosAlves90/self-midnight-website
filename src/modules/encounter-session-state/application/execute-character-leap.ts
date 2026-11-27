import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  getEncounterParticipantUserId,
  isValidEncounterPosition,
  type EncounterEventCommand,
  type EncounterState,
} from "@/modules/encounter-state";
import { getPowerEffectProfile } from "@/modules/powers";
import {
  getSessionActionRestriction,
  isHinderedCondition,
  isImmobileCondition,
  isProneCondition,
  type SessionState,
} from "@/modules/session-state";

type LeapCommand = Extract<EncounterEventCommand, { type: "leap" }>;

// Handbook pp. 11 and 167: Leaping rank - 2. Longer distances are not
// instantaneous and require airborne tracking beyond this 2D action.
const MAX_SHORT_LEAP_FEET = [0, 15, 30, 60, 120, 250, 500, 900, 1_800, 2_640];

function getSupportedLeapFeet(
  character: Pick<CharacterDocument, "powers" | "assets">,
) {
  let maxFeet = 0;
  for (const power of character.powers) {
    if (
      power.effects.length !== 1 ||
      power.effects[0]?.id !== "salto" ||
      power.modifiers.length !== 0 ||
      power.alternatives?.length ||
      power.primaryArrangementName !== undefined ||
      character.assets?.some((asset) =>
        asset.linkedPowerIds?.includes(power.id),
      )
    )
      continue;

    const options = power.effectOptions;
    if (
      options &&
      (Object.keys(options).some((key) => key !== "salto") ||
        Object.keys(options.salto ?? {}).some((key) => key !== "rank"))
    )
      continue;
    try {
      const profile = getPowerEffectProfile(power, "salto");
      if (
        profile.action === "livre" &&
        profile.range === "pessoal" &&
        profile.duration === "instantaneo" &&
        Number.isSafeInteger(profile.rank) &&
        profile.rank > 0
      ) {
        maxFeet = Math.max(
          maxFeet,
          MAX_SHORT_LEAP_FEET[Math.min(profile.rank, 9)]!,
        );
      }
    } catch {
      // Unsupported or corrupt sheet data is not a usable power profile.
    }
  }
  return maxFeet;
}

export function executeCharacterLeap(
  encounter: EncounterState,
  session: SessionState | undefined,
  event: LeapCommand,
  character: Pick<CharacterDocument, "id" | "userId" | "powers" | "assets">,
): EncounterState {
  const { participantId, position } = event;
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
      "Salto exige o personagem vinculado, em seu próprio turno e fora de veículo.",
    );
  }
  if (
    getSessionActionRestriction(session, participantId) === "stunned" ||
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
    throw new Error("O estado atual não permite executar este Salto simples.");
  }
  if (
    event.gmConfirmedGroundedPath !== true ||
    !isValidEncounterPosition(actor.position) ||
    !isValidEncounterPosition(position)
  ) {
    throw new Error(
      "Informe uma origem e um destino com trajeto válido confirmado pelo mestre.",
    );
  }
  const maxFeet = getSupportedLeapFeet(character);
  if (maxFeet === 0)
    throw new Error("A ficha não possui Salto simples independente.");
  const dx = BigInt(position.x) - BigInt(actor.position.x);
  const dy = BigInt(position.y) - BigInt(actor.position.y);
  const squared = dx * dx + dy * dy;
  if (squared === BigInt(0) || squared > BigInt(maxFeet) ** BigInt(2)) {
    throw new Error(
      `O destino deve estar a mais de 0 e até ${maxFeet} pés da origem.`,
    );
  }
  const action = applyEncounterEvent(
    encounter,
    {
      type: "spend-action",
      participantId,
      actionType: "free",
      actionNature: "physical",
    },
    session,
  );
  return applyEncounterEvent(action.state, {
    type: "set-position",
    participantId,
    position,
  }).state;
}
