import { describe, expect, it } from "vitest";
import { createEncounterState } from "../domain/encounter-state";
import type { EncounterEvent, EncounterState } from "../domain/types";
import type { EncounterEventCommand } from "./encounter-event-policy";
import {
  assertEncounterEventAuthorized,
  assertEncounterCreationAuthorized,
  assertTabletopEncounterActorAuthorized,
} from "./encounter-event-policy";
import { createCharacterEncounterParticipantId } from "../domain/participant-identity";

function activeState(): EncounterState {
  return {
    ...createEncounterState("encounter-1"),
    started: true,
    round: 1,
    participants: {
      "user-1": { id: "user-1", label: "Um", initiative: 10 },
      "user-2": { id: "user-2", label: "Dois", initiative: 5 },
    },
    initiativeOrder: ["user-1", "user-2"],
    activeParticipantId: "user-1",
    actionsByParticipant: {
      "user-1": { standard: 1, move: 1, free: 1 },
      "user-2": { standard: 1, move: 1, free: 1 },
    },
  };
}

describe("encounter event authorization policy", () => {
  it.each(["begin-aim", "maintain-aim"] as const)(
    "restricts %s to the active character owner or this encounter's GM",
    (type) => {
      const initial = activeState();
      const state = {
        ...initial,
        participants: {
          ...initial.participants,
          "user-1": { ...initial.participants["user-1"], userId: "owner" },
        },
      };
      const allowed = (
        actorId: string,
        isAdministrator: boolean,
        participantId = "user-1",
      ) =>
        assertEncounterEventAuthorized({
          actorId,
          isAdministrator,
          participantUserIds: ["owner", "user-2"],
          adminId: "gm",
          state,
          event: { type, participantId, expectedVersion: 2 },
        });
      expect(() => allowed("owner", false)).not.toThrow();
      expect(() => allowed("gm", true)).not.toThrow();
      expect(() => allowed("other-gm", true)).toThrow();
      expect(() => allowed("user-2", false)).toThrow();
      expect(() => allowed("owner", false, "user-2")).toThrow();
    },
  );

  it("authorizes drawing only for the active sheet owner and this encounter's GM", () => {
    const base = activeState();
    const state = {
      ...base,
      participants: {
        ...base.participants,
        "user-1": { ...base.participants["user-1"], characterId: "sheet", userId: "owner" },
        "user-2": { ...base.participants["user-2"], characterId: "other" },
      },
    };
    const authorize = (actorId: string, isAdministrator: boolean, participantId = "user-1") =>
      assertEncounterEventAuthorized({
        actorId,
        isAdministrator,
        adminId: "gm",
        participantUserIds: ["owner", "user-2"],
        state,
        event: { type: "draw-session-weapon", participantId, assetId: "weapon", expectedVersion: 1 },
      });
    expect(() => authorize("owner", false)).not.toThrow();
    expect(() => authorize("gm", true)).not.toThrow();
    expect(() => authorize("other-gm", true)).toThrow(/titular/);
    expect(() => authorize("user-2", false)).toThrow(/titular/);
    expect(() => authorize("gm", true, "user-2")).toThrow(/titular/);
  });

  it("allows only administrators to create an encounter", () => {
    expect(() => assertEncounterCreationAuthorized(false)).toThrow(
      "administrador",
    );
    expect(() => assertEncounterCreationAuthorized(true)).not.toThrow();
  });

  it("allows a participant to spend only their active turn", () => {
    const event: EncounterEvent = {
      type: "spend-action",
      participantId: "user-1",
      actionType: "standard",
    };

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).not.toThrow();

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-2",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow("próprio turno");
  });

  it("limits standing up to the active character and its owner or an administrator", () => {
    const event: Extract<EncounterEventCommand, { type: "stand-up" }> = {
      type: "stand-up",
      participantId: "user-1",
      method: "move",
    };
    const policyInput = {
      adminId: "admin-1",
      participantUserIds: ["user-1", "user-2"],
      state: activeState(),
      event,
    };

    expect(() =>
      assertEncounterEventAuthorized({
        ...policyInput,
        actorId: "user-1",
        isAdministrator: false,
      }),
    ).not.toThrow();
    expect(() =>
      assertEncounterEventAuthorized({
        ...policyInput,
        actorId: "user-2",
        isAdministrator: false,
      }),
    ).toThrow(/própria ficha/);
    expect(() =>
      assertEncounterEventAuthorized({
        ...policyInput,
        actorId: "admin-1",
        isAdministrator: true,
        event: { ...event, participantId: "user-2" },
      }),
    ).toThrow(/próprio turno/);
  });

  it("allows Hero Point recovery off-turn only for the participant's own character", () => {
    const event: EncounterEventCommand = {
      type: "recover-hero-point",
      participantId: "user-2",
      conditionInstanceId: "condition-1",
    };

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-2",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).not.toThrow();

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow("própria ficha");

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "admin-1",
        isAdministrator: true,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow("participante");
  });

  it("allows Seize Initiative only for the owning account, including when the requester is an administrator", () => {
    const participantId = createCharacterEncounterParticipantId(
      "user-2",
      "character-2",
    );
    const state: EncounterState = {
      ...createEncounterState("encounter-seize"),
      participants: {
        [participantId]: {
          id: participantId,
          userId: "user-2",
          characterId: "character-2",
          label: "Dois",
          initiative: 0,
          canSeizeInitiative: true,
          initiativeProfile: {
            id: participantId,
            agility: 2,
            dodge: 5,
            awareness: 2,
            improvedInitiativeRanks: 0,
          },
        },
      },
      initiativeOrder: [participantId],
    };
    const event: EncounterEventCommand = {
      type: "seize-initiative",
      participantId,
    };

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-2",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-2"],
        state,
        event,
      }),
    ).not.toThrow();
    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state,
        event,
      }),
    ).toThrow("própria ficha");
    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "admin-1",
        isAdministrator: true,
        adminId: "admin-1",
        participantUserIds: ["user-2"],
        state,
        event,
      }),
    ).toThrow("participante");
  });

  it("allows boarding and leaving only for the active participant", () => {
    for (const event of [
      {
        type: "board-vehicle" as const,
        passengerId: "user-1",
        vehicleParticipantId: "vehicle-1",
      },
      { type: "leave-vehicle" as const, passengerId: "user-1" },
    ]) {
      expect(() =>
        assertEncounterEventAuthorized({
          actorId: "user-1",
          isAdministrator: false,
          adminId: "admin-1",
          participantUserIds: ["user-1", "user-2"],
          state: activeState(),
          event,
        }),
      ).not.toThrow();

      expect(() =>
        assertEncounterEventAuthorized({
          actorId: "user-2",
          isAdministrator: false,
          adminId: "admin-1",
          participantUserIds: ["user-1", "user-2"],
          state: activeState(),
          event,
        }),
      ).toThrow("próprio turno");
    }

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event: {
          type: "board-vehicle",
          passengerId: "user-2",
          vehicleParticipantId: "vehicle-1",
        },
      }),
    ).toThrow("próprio turno");
  });

  it("authorizes an opaque active participant through its owning account", () => {
    const participantId = createCharacterEncounterParticipantId(
      "user-1",
      "character-a",
    );
    const state: EncounterState = {
      ...activeState(),
      participants: {
        [participantId]: {
          id: participantId,
          userId: "user-1",
          label: "Hero A",
          initiative: 10,
        },
        "user-2": activeState().participants["user-2"],
      },
      initiativeOrder: [participantId, "user-2"],
      activeParticipantId: participantId,
      actionsByParticipant: {
        [participantId]: { standard: 1, move: 1, free: 1 },
        "user-2": { standard: 1, move: 1, free: 1 },
      },
    };

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state,
        event: {
          type: "spend-action",
          participantId,
          actionType: "standard",
        },
      }),
    ).not.toThrow();

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-2",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state,
        event: {
          type: "spend-action",
          participantId,
          actionType: "standard",
        },
      }),
    ).toThrow("próprio turno");
  });

  it("does not let participants reconfigure the encounter or outsiders act", () => {
    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event: {
          type: "set-initiative",
          participantId: "user-2",
          initiative: 20,
        },
      }),
    ).toThrow("configurar");

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "outsider",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event: { type: "advance-turn" },
      }),
    ).toThrow("participante");
  });

  it("allows administrators to configure positions but not participants", () => {
    const event: EncounterEvent = {
      type: "set-position",
      participantId: "user-2",
      position: { x: 30, y: -15 },
    };

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "admin-1",
        isAdministrator: true,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).not.toThrow();

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow("configurar");
  });

  it("allows only administrators to configure a remote vehicle position", () => {
    const event: EncounterEvent = {
      type: "set-vehicle-position",
      participantId: "user-2",
      position: { x: 30, y: -15 },
    };

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "admin-1",
        isAdministrator: true,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).not.toThrow();

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow("configurar");
  });

  it("allows the active participant to move an attached vehicle only on their own turn", () => {
    const event: EncounterEventCommand = {
      type: "move-vehicle",
      participantId: "user-1",
      mode: "ground",
      position: { x: 30, y: 0 },
    };

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).not.toThrow();

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-2",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow("próprio turno");
  });

  it("allows the active participant to resolve a vehicle maneuver only on their own turn", () => {
    const event: EncounterEventCommand = {
      type: "vehicle-maneuver",
      participantId: "user-1",
      mode: "ground",
      maneuverId: "easy-turn",
      position: { x: 30, y: 0 },
    };

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).not.toThrow();

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-2",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow("próprio turno");
  });

  it("allows only the active pursuer to resolve a vehicle pursuit", () => {
    const event: EncounterEventCommand = {
      type: "resolve-vehicle-pursuit",
      pursuerParticipantId: "user-1",
      pursuedParticipantId: "user-2",
    };

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).not.toThrow();

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-2",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow("próprio turno");
  });

  it("allows only the encounter administrator to adjudicate Equipment lifecycle events", () => {
    const event: EncounterEventCommand = {
      type: "damage-equipment",
      participantId: "user-1",
      assetId: "field-kit",
      mode: "feature-loss",
      source: "gm-adjudication",
    };

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "admin-1",
        isAdministrator: true,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).not.toThrow();
    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow(/adjudicar|configurar|permitido/i);
    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "admin-2",
        isAdministrator: true,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow(/administrador/i);
  });

  it("allows only the encounter administrator to adjudicate Construct repair", () => {
    const event = {
      type: "repair-construct",
      participantId: "construct-1",
      check: { skillId: "TECNOLOGIA", outcome: "success" },
      source: "technology-check",
    } as unknown as EncounterEventCommand;

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "admin-1",
        isAdministrator: true,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).not.toThrow();
    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow(/Construct|adjudicar|permitido/i);
    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "admin-2",
        isAdministrator: true,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow(/administrador/i);
  });

  it("keeps inanimate object lifecycle adjudication administrator-only", () => {
    const objectEvent: EncounterEventCommand = {
      type: "adjudicate-object-damage",
      participantId: "object-wall",
      intent: "bend-break-destroy",
      failureDegrees: 2,
      source: "toughness-check",
    };
    const state: EncounterState = {
      ...activeState(),
      participants: {
        ...activeState().participants,
        "object-wall": {
          id: "object-wall",
          kind: "object",
          label: "Parede",
          initiative: 1,
        },
      },
      initiativeOrder: ["user-1", "user-2", "object-wall"],
    };

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "admin-1",
        isAdministrator: true,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state,
        event: objectEvent,
      }),
    ).not.toThrow();
    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "object-wall",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: { ...state, activeParticipantId: "object-wall" },
        event: objectEvent,
      }),
    ).toThrow(/administrador|adjudicar/i);
  });

  it("allows administrators to configure line-of-effect blockers only", () => {
    const event: EncounterEvent = {
      type: "add-line-of-effect-blocker",
      blocker: {
        id: "wall-a",
        start: { x: 10, y: -10 },
        end: { x: 10, y: 10 },
      },
    };

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "admin-1",
        isAdministrator: true,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).not.toThrow();

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow("configurar");
  });

  it("allows administrators to configure perception blockers but not participants", () => {
    const event = {
      type: "add-perception-blocker",
      participantId: "user-2",
      sense: "visual",
    } as unknown as EncounterEvent;

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "admin-1",
        isAdministrator: true,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).not.toThrow();

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow("configurar");
  });

  it("allows only the encounter administrator to toggle Regeneration source access", () => {
    const event = {
      type: "set-regeneration-source",
      participantId: "user-1",
      available: true,
    } as unknown as EncounterEvent;

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "admin-1",
        isAdministrator: true,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).not.toThrow();

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow(/administrador|configurar/i);

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "admin-2",
        isAdministrator: true,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow(/administrador|encontro/i);
  });
});

describe("alternate vehicle deployment authorization", () => {
  it("allows the owning player to call a vehicle without spending an action on their turn", () => {
    const state: EncounterState = {
      ...activeState(),
      activeParticipantId: "user-2",
      participants: {
        ...activeState().participants,
        "user-1": {
          ...activeState().participants["user-1"],
          userId: "user-1",
          characterId: "character-1",
        },
      },
    };

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state,
        event: {
          type: "deploy-alternate-vehicle",
          participantId: "user-1",
          assetId: "motorcycle",
        },
      }),
    ).not.toThrow();
  });

  it("rejects calls for a character owned by another player", () => {
    const state: EncounterState = {
      ...activeState(),
      participants: {
        ...activeState().participants,
        "user-1": {
          ...activeState().participants["user-1"],
          userId: "user-1",
          characterId: "character-1",
        },
      },
    };

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-2",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state,
        event: {
          type: "deploy-alternate-vehicle",
          participantId: "user-1",
          assetId: "motorcycle",
        },
      }),
    ).toThrow(/própria ficha/i);
  });
});

describe("GM skill adjudication authorization", () => {
  it("allows the encounter administrator to adjudicate a skill check", () => {
    const event = {
      type: "gm-adjudicate-skill-check",
      participantId: "user-1",
      skillId: "ESPECIALIDADE",
      specialization: "Direito",
      taskContext: "jumping over a gap",
      gmApproved: true,
      resultSummary: "success",
      gmDecision: "it worked",
    } as unknown as EncounterEventCommand;

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "admin-1",
        isAdministrator: true,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).not.toThrow();
  });

  it("rejects a non-administrator from adjudicating a skill check", () => {
    const event = {
      type: "gm-adjudicate-skill-check",
      participantId: "user-1",
      skillId: "ESPECIALIDADE",
      specialization: "Direito",
      taskContext: "jumping over a gap",
      gmApproved: true,
      resultSummary: "success",
      gmDecision: "it worked",
    } as unknown as EncounterEventCommand;

    expect(() =>
      assertEncounterEventAuthorized({
        actorId: "user-1",
        isAdministrator: false,
        adminId: "admin-1",
        participantUserIds: ["user-1", "user-2"],
        state: activeState(),
        event,
      }),
    ).toThrow(/administrador/i);
  });
});

describe("tabletop character ownership independent of the referee role", () => {
  const owner = "guest-owner";
  const linked = createCharacterEncounterParticipantId(owner, "hero-sheet");
  const npc = "campaign-npc";
  const actorId = "table-host";
  const state: EncounterState = {
    ...activeState(),
    activeParticipantId: linked,
    participants: {
      [linked]: { id: linked, characterId: "hero-sheet", userId: owner, label: "Guest hero", initiative: 10 },
      [npc]: { id: npc, characterId: "npc-sheet", userId: actorId, npcCampaignId: "campaign", label: "NPC", initiative: 5 },
      scene: { id: "scene", label: "Scene token", initiative: 2 },
      object: { id: "object", kind: "object", label: "Object", initiative: 1 },
    },
  };
  const context = { tabletop: true, actorId, isAdministrator: true, adminId: actorId, participantUserIds: [owner], state };

  const ordinaryEvents = [
    { type: "begin-defend", participantId: linked },
    { type: "begin-aim", participantId: linked },
    { type: "maintain-aim", participantId: linked },
    { type: "spend-action", participantId: linked, actionType: "standard" },
    { type: "delay-turn", participantId: linked },
    { type: "manage-scene-variable", participantId: linked, powerId: "variable", expectedVersion: 1, operation: "end" },
    { type: "trip-maneuver", participantId: linked, targetId: npc, landing: { x: 5, y: 0 }, expectedVersion: 1 },
    { type: "daze", participantId: linked, targetId: npc, interaction: "understands", skillId: "INTIMIDACAO", expectedVersion: 1 },
    { type: "basic-move-object", participantId: linked, targetId: "object", powerId: "object-power", destination: { x: 5, y: 0 }, expectedVersion: 1 },
    { type: "spend-team-attack", participantIds: [linked], actionType: "standard" },
    { type: "scene-object-attack", participantId: linked, targetId: npc, objectId: "object", expectedVersion: 1, mode: "harmless-thrown" },
    { type: "board-vehicle", passengerId: linked, vehicleParticipantId: npc },
    { type: "redirect-attack", tricksterId: linked, targetId: npc, expectedVersion: 1 },
    { type: "deploy-alternate-vehicle", participantId: linked, assetId: "vehicle" },
    { type: "manage-movement-effect", participantId: linked, powerId: "flight", operation: "activate", expectedVersion: 1 },
  ] as const satisfies readonly EncounterEventCommand[];

  it.each(ordinaryEvents)("uses the recorded actor for $type", (event) => {
    expect(() => assertTabletopEncounterActorAuthorized({ ...context, event })).toThrow(/titular/);
    expect(() => assertTabletopEncounterActorAuthorized({ ...context, event, actorId: owner, isAdministrator: false })).not.toThrow();
    expect(() => assertTabletopEncounterActorAuthorized({ ...context, event, actorId: "uninvited", isAdministrator: false })).toThrow(/titular/);
    expect(() => assertTabletopEncounterActorAuthorized({ ...context, event, tabletop: false })).not.toThrow();
  });

  it("preserves NPC and scene-token control, but not object actions", () => {
    for (const participantId of [npc, "scene"]) {
      expect(() => assertTabletopEncounterActorAuthorized({
        ...context, event: { type: "spend-action", participantId, actionType: "standard" },
      })).not.toThrow();
    }
    expect(() => assertTabletopEncounterActorAuthorized({
      ...context, event: { type: "spend-action", participantId: "object", actionType: "standard" },
    })).toThrow(/titular/);
  });

  it("leaves map positioning, turn moderation and authorized GM recovery unchanged", () => {
    for (const event of [
      { type: "set-position", participantId: linked, position: { x: 5, y: 0 } },
      { type: "advance-turn" },
      { type: "manage-scene-summon", participantId: linked, powerId: "summon", expectedVersion: 1, operation: "confirm-recovery", confirmed: true },
    ] as const satisfies readonly EncounterEventCommand[]) {
      expect(() => assertTabletopEncounterActorAuthorized({ ...context, event })).not.toThrow();
    }
  });
});
