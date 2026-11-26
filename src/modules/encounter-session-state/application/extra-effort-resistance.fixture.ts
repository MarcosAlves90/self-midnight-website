import { INITIAL_ATTRIBUTES } from "@/lib/character/attributes";
import type { CharacterDocument } from "@/lib/types/character";
import {
  applyEncounterEvent,
  createEncounterState,
} from "@/modules/encounter-state";
import { createAfflictionRecoverySchedule } from "@/modules/power-uses";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import type { EncounterDocument } from "@/services/repository/encounter-repo";
import type { Power } from "@/modules/powers";

export const resistanceParticipantId = "target";
export const resistanceCommand = {
  type: "extra-effort-affliction-resistance",
  participantId: resistanceParticipantId,
  scheduleId: "affliction-recovery:pressure:aflicao:caster:target",
  expectedVersion: 3,
} as const;

export function resistanceFixture(absentWill = false, dazed = true): EncounterDocument {
  const power: Power = {
    id: "pressure",
    name: "Pressão",
    rank: 5,
    descriptors: ["mental"],
    modifiers: [],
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
    effectOptions: {
      aflicao: {
        aflicaoResistencia: "vontade",
        aflicaoGrau1: dazed ? "tonto" : "vulneravel",
        aflicaoGrau2: "atordoado",
        aflicaoGrau3: "incapacitado",
      },
    },
  };
  let encounter = createEncounterState("encounter-1");
  let session = createSessionState();
  for (const [id, userId, initiative] of [
    ["target", "owner-1", 10],
    ["caster", "caster-1", 5],
  ] as const) {
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant: {
        id,
        userId,
        label: id,
        initiative,
        characterId: `char-${id}`,
      },
    }).state;
    session = applySessionEvent(session, {
      type: "register-participant",
      participantId: id,
      kind: "character",
      ...(id === "target" && absentWill ? { absentAbilities: ["PRO"] } : {}),
    }).state;
  }
  encounter = applyEncounterEvent(encounter, { type: "start-encounter" }).state;
  encounter = applyEncounterEvent(encounter, {
    type: "enqueue-affliction-recovery-schedules",
    schedules: [
      createAfflictionRecoverySchedule({
        power,
        actorId: "caster",
        targetId: "target",
        effectId: "aflicao",
        modifiers: [],
        difficulty: { label: "CD", value: 15, kind: "cd" },
      }),
    ],
  }).state;
  session = applySessionEvent(session, {
    type: "apply-condition",
    condition: {
      id: "affliction-stage",
      participantId: "target",
      conditionId: dazed ? "tonto" : "vulneravel",
      stage: 1,
      label: dazed ? "Tonto" : "Vulnerável",
      components: ["condition"],
      source: "power:pressure:effect:aflicao",
    },
  }).state;
  return {
    id: "encounter-1",
    adminId: "admin",
    title: "Resistência",
    participantUserIds: ["owner-1", "caster-1"],
    state: encounter,
    session,
    status: "active",
    version: 3,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

export function resistanceCharacter(will = 0): CharacterDocument {
  return {
    id: "char-target",
    userId: "owner-1",
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 1,
    identity: {
      name: "Alvo",
      heroName: "Alvo",
    } as CharacterDocument["identity"],
    attributes: INITIAL_ATTRIBUTES.map((attribute) => ({
      ...attribute,
      value: 0,
    })),
    skills: [],
    powers: [],
    advantages: [],
    customDescriptors: [],
    status: { powerLevel: 10, extraPoints: 0 },
    defenses: {
      aparar: 0,
      esquiva: 0,
      fortitude: 0,
      resistencia: 0,
      vontade: will,
    },
  };
}
