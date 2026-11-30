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

function getSupportedLeapProfiles(
  character: Pick<CharacterDocument, "powers" | "assets">,
) {
  const results: { feet: number; full: boolean }[] = [];
  for (const power of character.powers) {
    if (
      power.effects.length !== 1 ||
      power.effects[0]?.id !== "salto" ||
      power.alternatives?.length ||
      power.primaryArrangementName !== undefined ||
      character.assets?.some((asset) =>
        asset.linkedPowerIds?.includes(power.id),
      )
    )
      continue;

    const full = power.modifiers.length === 1 && power.modifiers.some((modifier) =>
      modifier.modifierId === "salto-potencia-total" &&
      (modifier.appliesTo ?? modifier.modifier.appliesTo)?.includes("salto") &&
      Object.entries(modifier.options ?? {}).every(([key, value]) => key === "rank" && value === 1));
    if (power.modifiers.length && !full) continue;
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
        if (full && profile.rank > 9) continue; // Requires time in the air.
        results.push({ feet: MAX_SHORT_LEAP_FEET[Math.min(profile.rank, 9)], full });
      }
    } catch {
      // Unsupported or corrupt sheet data is not a usable power profile.
    }
  }
  return results;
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
  const profiles = getSupportedLeapProfiles(character);
  if (!profiles.length)
    throw new Error("A ficha não possui Salto independente compatível com este mapa.");
  const dx = BigInt(position.x) - BigInt(actor.position.x);
  const dy = BigInt(position.y) - BigInt(actor.position.y);
  const squared = dx * dx + dy * dy;
  if (squared === BigInt(0) || !profiles.some(({ feet, full }) => {
    const maximumSquared = BigInt(feet) ** BigInt(2);
    return full ? squared === maximumSquared : squared <= maximumSquared;
  })) {
    const basicFeet = Math.max(0, ...profiles.filter(({ full }) => !full).map(({ feet }) => feet));
    const fullFeet = [...new Set(profiles.filter(({ full }) => full).map(({ feet }) => feet))];
    const summary = [basicFeet > 0 ? "até " + basicFeet + " pés" : "", fullFeet.length ? "Potência Total: exatamente " + fullFeet.join(" ou ") + " pés" : ""]
      .filter(Boolean).join("; ");
    throw new Error("O destino deve estar a mais de 0 pés e satisfazer o perfil de Salto (" + summary + ").");
  }
  // This supported planar profile cannot prove elevation over a solid obstacle.
  if (isLineOfEffectBlocked(actor.position, position, encounter.lineOfEffectBlockers))
    throw new Error("O Salto planar não pode atravessar um obstáculo confirmado.");
  if (Object.values(encounter.participants).some((other) => other.id !== participantId &&
    other.position?.x === position.x && other.position.y === position.y))
    throw new Error("O ponto de aterrissagem está ocupado.");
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
