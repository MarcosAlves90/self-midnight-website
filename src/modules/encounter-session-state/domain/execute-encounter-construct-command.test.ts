import { describe, expect, it } from "vitest";
import {
  applyEncounterEvent,
  createEncounterState,
  type EncounterConstructCommand,
} from "@/modules/encounter-state";
import { createConstructParticipantRegistrationEvent } from "@/modules/constructs";
import { applySessionEvent, createSessionState } from "@/modules/session-state";
import { executeEncounterConstructCommand } from "./execute-encounter-construct-command";

function fixture(
  kind: "intellect-presence" | "strength-agility" = "intellect-presence",
) {
  let state = createEncounterState("encounter");
  for (const [id, userId, initiative] of [
    ["pilot", "pilot-account", 15],
    ["backup", "backup-account", 10],
    ["construct", "gm-account", 0],
  ] as const) {
    state = applyEncounterEvent(state, {
      type: "add-participant",
      participant: {
        id,
        userId,
        characterId: id + "-sheet",
        initiative,
        label: id,
      },
    }).state;
  }
  const session = applySessionEvent(
    createSessionState(),
    createConstructParticipantRegistrationEvent({
      participantId: "construct",
      profile: {
        kind: "construct",
        absentAbilities: kind,
        noStamina: true,
        fortitudeImmunity: true,
      },
    }),
  ).state;
  function issue(
    actorUserId: string,
    event: EncounterConstructCommand,
    isAdministrator = false,
  ) {
    return executeEncounterConstructCommand({
      state,
      session,
      actorUserId,
      gmUserId: "gm-account",
      isAdministrator,
      participantUserIds: ["pilot-account", "backup-account", "gm-account"],
      event,
    });
  }
  return {
    issue,
    get state() {
      return state;
    },
    set state(value) {
      state = value;
    },
  };
}
const authority = (
  ownerParticipantId: string | null,
): EncounterConstructCommand => ({
  type: "set-construct-authority",
  participantId: "construct",
  ownerParticipantId,
});
const order = {
  type: "issue-construct-order",
  participantId: "construct",
  text: "  Guarde a entrada. ",
} as const;

describe("persisted Encounter Construct authority", () => {
  it("costs the current owner's move action and persists a literal order across reload and transfer", () => {
    const f = fixture();
    f.state = f.issue("gm-account", authority("pilot"), true);
    f.state = applyEncounterEvent(f.state, { type: "start-encounter" }).state;
    expect(() => f.issue("backup-account", order)).toThrow("controlador");
    f.state = f.issue("pilot-account", order);
    expect(f.state.actionsByParticipant.pilot.move).toBe(0);
    expect(f.state.constructAuthorityById?.construct.lastOrder).toMatchObject({
      text: "Guarde a entrada.",
      actionCost: "move",
      interpretation: "literal",
      issuedBy: "pilot",
    });
    f.state = JSON.parse(JSON.stringify(f.state));
    expect(f.state.constructControlHistory).toHaveLength(2);
    f.state = f.issue("gm-account", authority("backup"), true);
    expect(() => f.issue("pilot-account", order)).toThrow("controlador");
    expect(() => f.issue("backup-account", order)).toThrow(/active|turn/i);
    expect(f.state.constructAuthorityById?.construct.lastOrder?.issuedBy).toBe(
      "pilot",
    );
    f.state = f.issue("gm-account", authority(null), true);
    expect(() => f.issue("backup-account", order)).toThrow("controlador");
    expect(
      f.state.constructAuthorityById?.construct.ownerParticipantId,
    ).toBeNull();
  });

  it("uses the typed profile, rejects unauthorized authority, and revokes automatically when the controller leaves", () => {
    const f = fixture("strength-agility");
    expect(() => f.issue("outsider-gm", authority("pilot"), true)).toThrow(
      "não é participante",
    );
    expect(() => f.issue("pilot-account", authority("backup"))).toThrow(
      "Somente o GM",
    );
    expect(() => f.issue("gm-account", authority("construct"), true)).toThrow(
      "outra ficha",
    );
    expect(() =>
      f.issue(
        "gm-account",
        {
          ...order,
          type: "set-construct-authority",
          participantId: "pilot",
          ownerParticipantId: "backup",
        },
        true,
      ),
    ).toThrow("perfil");
    f.state = f.issue("gm-account", authority("pilot"), true);
    expect(f.state.constructAuthorityById?.construct.mode).toBe(
      "immobile-intellect",
    );
    f.state = applyEncounterEvent(f.state, {
      type: "remove-participant",
      participantId: "pilot",
    }).state;
    expect(
      f.state.constructAuthorityById?.construct.ownerParticipantId,
    ).toBeNull();
    expect(f.state.constructControlHistory?.at(-1)).toMatchObject({
      actorUserId: null,
      authority: { ownerParticipantId: null },
    });
  });
});
