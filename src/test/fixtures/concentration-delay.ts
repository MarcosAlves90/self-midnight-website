import {
  applyEncounterEvent,
  createCharacterEncounterParticipantId,
  createEncounterState,
} from "@/modules/encounter-state";
import { createNullifySuppression } from "@/modules/power-uses/domain/nullify-suppression-ledger";
import { createConcentrationWeakenRecord } from "@/modules/power-uses/domain/concentration-weaken-ledger";
import { createPowerConcentrationAffliction } from "@/modules/power-uses/domain/execute-concentration-power-affliction";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";

export function concentrationDelayFixture(wrapsRound: boolean) {
  const id = "encounter-1";
  const owner = "owner-1";
  const caster = "caster-1";
  const targetId = createCharacterEncounterParticipantId(owner, "hero-1");
  const actorId = createCharacterEncounterParticipantId(caster, "hero-2");
  const roster = [
    {
      id: targetId,
      userId: owner,
      characterId: "hero-1",
      label: "Hero",
      initiative: wrapsRound ? 20 : 10,
    },
    {
      id: actorId,
      userId: caster,
      characterId: "hero-2",
      label: "Caster",
      initiative: wrapsRound ? 10 : 20,
    },
  ];
  let state = createEncounterState(id);
  let session = createSessionState();
  for (const participant of roster) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant,
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: participant.id,
      kind: "character",
      ...(participant.id === targetId
        ? {
            protectionEffects: [
              {
                powerId: "force-field",
                label: "Campo",
                duration: "sustentado",
                rank: 4,
                impervious: 0,
                status: "inactive",
              },
            ],
          }
        : {}),
    }).state;
  }
  state = applyEncounterEvent(state, { type: "start-encounter" }).state;
  while (state.activeParticipantId !== actorId) {
    state = applyEncounterEvent(state, { type: "advance-turn" }).state;
  }
  const power = (id: string) => ({
    id,
    name: id,
    rank: 5,
    descriptors: [],
    effects: [],
    modifiers: [],
  });
  state = {
    ...state,
    nullifySuppressions: [
      createNullifySuppression("force-field", "Campo", {
        encounterId: id,
        nullifierId: actorId,
        targetId,
        effectUserId: targetId,
        targetRole: "user",
        powerId: "nullify",
        effectId: "protecao",
        effectRank: 5,
        targetResistance: 4,
        targetResistanceKind: "effect-rank",
        counterModifiers: [],
        targetModifiers: [],
        lastMaintainedTurnKey: `1:${actorId}`,
        nextMaintenanceTurnKey: `2:${actorId}`,
      }),
    ],
    concentrationWeakens: [
      createConcentrationWeakenRecord(id, 1, {
        actorId,
        targetId,
        power: power("weaken"),
        effectId: "enfraquecer",
        traitId: "esquiva",
        confirmedHitRank: 5,
        resistanceModifiers: [],
      }),
    ],
    concentrationAfflictions: [
      createPowerConcentrationAffliction(
        state,
        {
          actorId,
          targetId,
          power: {
            ...power("affliction"),
            modifiers: [
              {
                id: "concentration",
                modifierId: "concentracao-aflicao",
                modifier: {
                  id: "concentracao-aflicao",
                  name: "Concentração",
                  type: "extra",
                  costPerRank: 1,
                  description: "",
                },
              },
            ],
            effects: [
              {
                id: "aflicao",
                name: "Aflição",
                baseCost: 1,
                description: "",
                category: "ataque",
                action: "padrao",
                range: "distancia",
                duration: "instantaneo",
              },
            ],
          },
          effectId: "aflicao",
          effectRank: 5,
          conditionInstanceIdPrefix: "condition",
          resistanceModifiers: [],
        },
        `1:${actorId}`,
      ),
    ],
  };
  do {
    state = applyEncounterEvent(state, { type: "advance-turn" }).state;
  } while (state.round === 1 || state.activeParticipantId !== actorId);
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "condition:degree-1",
      participantId: targetId,
      conditionId: "tonto",
      label: "Tonto",
      components: ["condition"],
    },
  }).state;
  session = applySessionEvent(session, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      id: "weakened",
      participantId: targetId,
      traitId: "esquiva",
      source: "power:weaken:effect:enfraquecer",
      points: 2,
      maximum: 5,
    },
  }).state;
  const document: EncounterDocument = {
    id,
    adminId: owner,
    title: "Concentração",
    participantUserIds: [owner, caster],
    state,
    session,
    status: "active",
    version: 7,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
  return {
    document,
    owner,
    caster,
    targetId,
    delay: { type: "delay-turn", participantId: actorId } as const,
    reactivate: {
      type: "manage-nullify-concentration",
      mode: "reactivate",
      participantId: targetId,
      concentrationId: state.nullifySuppressions![0].id,
      turnKey: `${wrapsRound ? 3 : 2}:${targetId}`,
    } as const,
    activate: {
      type: "manage-protection",
      participantId: targetId,
      powerId: "force-field",
      operation: "activate",
      round: wrapsRound ? 3 : 2,
      requestId: "protection-after-delay",
    } as const,
  };
}


export function movementDelayFixture(wraps: boolean) {
  const { document, ...fixture } = concentrationDelayFixture(wraps);
  const { targetId, delay } = fixture;
  const old = document.state.nullifySuppressions![0];
  const actorId = delay.participantId;
  const target = document.session!.participants[targetId];
  const actor = document.session!.participants[actorId];
  const updated: EncounterDocument = {
    ...document,
    state: { ...document.state, nullifySuppressions: wraps ? [...document.state.nullifySuppressions!,
      createNullifySuppression("passive-flight", "Voo", { ...old.token, effectId: "voo" })] : document.state.nullifySuppressions },
    session: { ...document.session!, participants: { ...document.session!.participants,
      [targetId]: { ...target, movementEffects: [{ powerId: "passive-flight", effectId: "voo",
        mode: "flight", label: "Voo", duration: "permanente", status: "interrupted", rank: 2 }] },
      [actorId]: { ...actor, movementEffects: [{ powerId: "sustained-speed", effectId: "velocidade",
        mode: "ground", label: "Velocidade", duration: "sustentado", status: "active", rank: 2, maintainedRound: 1 }] },
    } },
  };
  return { document: updated, ...fixture };
}
