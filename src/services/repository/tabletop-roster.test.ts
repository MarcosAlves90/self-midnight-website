import { describe, expect, it } from "vitest";
import { applyEncounterEvent, getEncounterParticipantUserId, startEncounterStateWithInitiative } from "@/modules/encounter-state";
import { canManageEncounter, createEncounterDocument } from "./encounter-repo";
import { addTabletopCharacter, addTabletopObject, assertTabletopCommand, inviteToTabletop, parseTabletopCommand, revokeTabletopAccess } from "./tabletop-roster";

const empty = () => createEncounterDocument({
  title: "Map", participants: [], tabletop: true,
}, "map-a", "host");

describe("shared tabletop roster", () => {
  it("creates a playable lobby without a campaign, fixture, or initiative", () => {
    const table = empty();
    expect(table.state.started).toBe(false);
    expect(table.state.participants).toEqual({});
    expect(table.session?.participants).toEqual({});
    expect(table.participantUserIds).toEqual([]);
    expect(canManageEncounter(table, "host", false)).toBe(true);
    expect(canManageEncounter(table, "site-admin", true)).toBe(false);
    expect(canManageEncounter({ adminId: "host" }, "host", false)).toBe(false);
  });

  it("separates access from combatants and keeps invitations idempotent", () => {
    const table = empty();
    const invite = parseTabletopCommand({ type: "invite", email: "  Player@Example.Test " });
    expect(invite).toEqual({ type: "invite", email: "player@example.test" });
    expect(() => assertTabletopCommand(table, "player", invite)).toThrow("permissão");
    expect(() => assertTabletopCommand(table, "host", invite)).not.toThrow();
    const shared = inviteToTabletop(table, "player");
    expect(inviteToTabletop(shared, "player")).toBe(shared);
    expect(inviteToTabletop(shared, "host")).toBe(shared);
    expect(shared.participantUserIds).toEqual(["player"]);
    expect(shared.version).toBe(2);
    expect(shared.state.initiativeOrder).toEqual([]);
  });

  it("adds an invited user's own combatant before combat, preserving other state", () => {
    const shared = inviteToTabletop(empty(), "player");
    const add = parseTabletopCommand({ type: "add-character", characterId: "hero" });
    expect(() => assertTabletopCommand(shared, "outsider", add)).toThrow("permissão");
    expect(() => assertTabletopCommand(shared, "player", add)).not.toThrow();
    const pc = { userId: "player", characterId: "hero", label: "Vega", initiative: 16 };
    const placed = addTabletopCharacter(shared, pc);
    const pcId = placed.state.initiativeOrder[0];
    const subsequent = addTabletopCharacter(placed, {
      userId: "host", characterId: "hero", label: "Orion", initiative: 8,
    });
    expect(subsequent.state.initiativeOrder).toHaveLength(2);
    expect(subsequent.state.participants[pcId]).toEqual(placed.state.participants[pcId]);
    expect(getEncounterParticipantUserId(subsequent.state.participants[pcId])).toBe("player");
    expect(subsequent.session?.participants[pcId]).toEqual(placed.session?.participants[pcId]);
    expect(() => addTabletopCharacter(subsequent, pc)).toThrow("já está");
    const active = { ...subsequent, state: applyEncounterEvent(subsequent.state, { type: "start-encounter" }).state };
    expect(() => assertTabletopCommand(active, "player", add)).not.toThrow();
    const late = addTabletopCharacter(active, {
      userId: "player", characterId: "hero-late", label: "Vega II", initiative: 100,
    });
    const lateId = late.state.initiativeOrder.at(-1)!;
    expect(late.state.participants[lateId]).toMatchObject({ label: "Vega II", sceneOnly: true });
    expect(late.state.actionsByParticipant[lateId]).toEqual({ standard: 0, move: 0, free: 0 });
    expect(late.state.activeParticipantId).toBe(active.state.activeParticipantId);
    expect(() => assertTabletopCommand({ ...subsequent, status: "ended" }, "player", add)).toThrow("não está disponível");
  });

  it("revokes access without dropping an actor from the map", () => {
    const table = inviteToTabletop(empty(), "player");
    expect(parseTabletopCommand({ type: "revoke", userId: "player" }))
      .toEqual({ type: "revoke", userId: "player" });
    expect(() => parseTabletopCommand({ type: "revoke", email: "player@example.test" })).toThrow();
    expect(() => revokeTabletopAccess(table, "unknown")).toThrow("não está na lista");
    expect(revokeTabletopAccess(table, "player")).toMatchObject({ participantUserIds: [], version: 3 });
    expect(() => revokeTabletopAccess(table, "host")).toThrow("criador");
    const withHero = addTabletopCharacter(table, {
      userId: "player", characterId: "hero", label: "Vega", initiative: 16,
    });
    expect(() => revokeTabletopAccess(withHero, "player")).toThrow("ficha");
  });

  it("lets only the host add an object during combat without giving it a turn", () => {
    const scene = addTabletopCharacter(inviteToTabletop(empty(), "guest"),
      { userId: "host", characterId: "hero", label: "Orion", initiative: 12 });
    const command = { type: "add-object", label: "Crate", material: "wood" } as const;
    expect(parseTabletopCommand(command)).toEqual(command);
    expect(() => parseTabletopCommand({ ...command, material: "__proto__" })).toThrow();
    const before = addTabletopObject(scene, command, "early-crate");
    const state = applyEncounterEvent(before.state, { type: "start-encounter" }).state;
    expect(state.activeParticipantId).not.toBe("early-crate");
    const active = { ...before, state };
    expect(() => assertTabletopCommand(active, "guest", command)).toThrow();
    expect(() => assertTabletopCommand(active, "host", command)).not.toThrow();
    const addition = addTabletopObject(active, command, "late-crate");
    expect(addition.state.participants["late-crate"]).toMatchObject({ kind: "object", label: "Crate" });
    expect(addition.session?.participants["late-crate"]).toMatchObject({ kind: "object" });
    expect(addition.state.activeParticipantId).toBe(state.activeParticipantId);
    expect(addition.state.actionsByParticipant).toEqual({
      ...state.actionsByParticipant, "late-crate": { standard: 0, move: 0, free: 0 },
    });
    expect(addition.state.round).toBe(state.round);
    expect(applyEncounterEvent(addition.state, { type: "advance-turn" }).state.activeParticipantId).toBe(state.activeParticipantId);
  });

  it("starts combat for the selected roster without dropping bystanders from the scene", () => {
    const one = addTabletopCharacter(empty(), { userId: "host", characterId: "hero", label: "Hero", initiative: 8 });
    const [heroId] = one.state.initiativeOrder;
    const two = addTabletopCharacter(one, { userId: "host", characterId: "witness", label: "Witness", initiative: 18 });
    const witnessId = two.state.initiativeOrder.find((id) => id !== heroId)!;
    const scene = addTabletopObject(two, { type: "add-object", label: "Crate", material: "wood" }, "scenery");
    for (const invalid of [[], ["unknown"], [heroId, heroId], ["scenery"]]) {
      expect(() => startEncounterStateWithInitiative(scene.state, () => 10, undefined, invalid)).toThrow(/personagem/);
    }
    const active = startEncounterStateWithInitiative(scene.state, () => 10, undefined, [heroId]).state;
    expect(active.activeParticipantId).toBe(heroId);
    expect(active.participants[witnessId]).toMatchObject({ label: "Witness", sceneOnly: true });
    expect(active.participants.scenery.kind).toBe("object");
    expect(active.actionsByParticipant[witnessId]).toEqual({ standard: 0, move: 0, free: 0 });
    expect(applyEncounterEvent(active, { type: "advance-turn" }).state.activeParticipantId).toBe(heroId);
  });

  it("rejects path traversal, forged ownership, and malformed recipients", () => {
    for (const forged of [
      null, [], { type: "invite", email: "not-an-email" },
      { type: "invite", email: "player@example.test", uid: "victim" },
      { type: "add-character", characterId: "../hero" },
      { type: "add-character", characterId: "hero", userId: "victim" },
      { type: "add-character", characterId: "hero", vehicleAssetId: 42 },
    ]) expect(() => parseTabletopCommand(forged)).toThrow();
  });
});
