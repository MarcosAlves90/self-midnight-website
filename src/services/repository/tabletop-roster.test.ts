import { isVulnerableToFeint } from "@/modules/encounter-state/domain/feint-maneuver";
import { describe, expect, it } from "vitest";
import { applyEncounterEvent, createCharacterEncounterParticipantId, getEncounterParticipantUserId, startEncounterStateWithInitiative } from "@/modules/encounter-state";
import { setSensoryDefenseWindow } from "@/modules/power-uses/domain/sensory-defense-window";
import { canManageEncounter, createEncounterDocument, duplicateEncounterDocument } from "./encounter-repo";
import { addTabletopCharacter, addTabletopObject, assertTabletopCommand, changeTableVisibility, endTabletopCombat, inviteToTabletop, joinTabletopCombat, leaveTabletopCombat, parseTabletopCommand, placeExistingTabletopPiece, removeTabletop, removeTabletopPiece, revokeTabletopAccess } from "./tabletop-roster";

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
    expect(canManageEncounter(table, "host", false)).toBe(false);
    expect(canManageEncounter(table, "site-admin", true)).toBe(true);
    expect(canManageEncounter({ adminId: "host" }, "host", false)).toBe(false);
  });

  it("lets only the owner change visibility and retains privacy when cloning", () => {
    const table = inviteToTabletop(empty(), "player");
    const command = { type: "set-visibility", hiddenFromOtherAdmins: true, expectedVersion: table.version } as const;
    expect(parseTabletopCommand(command)).toEqual(command);
    expect(() => assertTabletopCommand(table, "other-admin", command, true)).toThrow();
    expect(() => assertTabletopCommand(table, "host", command, true)).not.toThrow();
    const privateTable = changeTableVisibility(table, command);
    expect(privateTable.hiddenFromOtherAdmins).toBe(true);
    expect(privateTable.participantUserIds).toEqual(["player"]);
    expect(privateTable.state).toBe(table.state);
    expect(() => changeTableVisibility(privateTable, command)).toThrow();
    const clone = duplicateEncounterDocument(privateTable, "clone", { title: "Clone" });
    expect(clone.hiddenFromOtherAdmins).toBe(true);
    expect(clone.adminId).toBe("host");
    expect(changeTableVisibility(privateTable, {
      ...command, expectedVersion: privateTable.version, hiddenFromOtherAdmins: false,
    }).hiddenFromOtherAdmins).toBeUndefined();
  });

  it("separates access from combatants and keeps invitations idempotent", () => {
    const table = empty();
    const invite = parseTabletopCommand({ type: "invite", email: "  Player@Example.Test " });
    expect(invite).toEqual({ type: "invite", email: "player@example.test" });
    expect(() => assertTabletopCommand(table, "player", invite)).toThrow("permissão");
    expect(() => assertTabletopCommand(table, "host", invite, true)).not.toThrow();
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

  it("places a new sheet in one revision without inserting it into the active turn", () => {
    const host = { userId: "host", characterId: "lead", label: "Lead", initiative: 14 };
    const first = addTabletopCharacter(empty(), host);
    const active = { ...first, state: applyEncounterEvent(first.state, { type: "start-encounter" }).state };
    const newcomer = { userId: "host", characterId: "late", label: "Late", initiative: 20 };
    const position = { x: -5, y: 10 };
    const placed = addTabletopCharacter(active, newcomer, position);
    const participantId = createCharacterEncounterParticipantId("host", "late");
    expect(placed.version).toBe(active.version + 1);
    expect(placed.state.participants[participantId]).toMatchObject({ position, sceneOnly: true });
    expect(placed.state.activeParticipantId).toBe(active.state.activeParticipantId);
    expect(placed.state.actionsByParticipant[participantId].standard).toBe(0);
    expect(active.state.participants[participantId]).toBeUndefined();
    expect(() => addTabletopCharacter(placed, newcomer, { x: 5, y: 5 })).toThrow();
  });

  it("guards the tray placement path without disabling a player's normal sheet addition", () => {
    const before = inviteToTabletop(empty(), "player");
    const sheet = { userId: "player", characterId: "hero", label: "Vega", initiative: 16 };
    const candidate = { type: "add-character", characterId: sheet.characterId };
    const position = { x: -10, y: 15 };
    expect(() => assertTabletopCommand(before, "player", parseTabletopCommand(candidate))).not.toThrow();
    expect(() => assertTabletopCommand(before, "player", parseTabletopCommand({ ...candidate, position, expectedVersion: before.version }))).toThrow();
    expect(() => assertTabletopCommand(before, "host", parseTabletopCommand({ ...candidate, position, expectedVersion: before.version }), true)).not.toThrow();
    for (const bad of [{ x: 1, y: 5 }, { x: 10, y: Infinity }, [5, 5], null, { x: 0, y: 0, z: 0 }])
      expect(() => parseTabletopCommand({ ...candidate, position: bad })).toThrow();
    const withSheet = addTabletopCharacter(before, sheet);
    const participantId = createCharacterEncounterParticipantId("player", "hero");
    const command = { type: "place-existing-piece", participantId, position, expectedVersion: withSheet.version } as const;
    expect(parseTabletopCommand(command)).toEqual(command);
    expect(() => assertTabletopCommand(withSheet, "player", command)).toThrow();
    const placed = placeExistingTabletopPiece(withSheet, command);
    expect(placed.state.participants[participantId].position).toEqual(position);
    expect(Object.keys(placed.state.participants)).toEqual([participantId]);
    expect(placed.version).toBe(withSheet.version + 1);
    expect(() => placeExistingTabletopPiece(placed, { ...command, position: { x: 0, y: 0 } })).toThrow();
  });

  it("blocks occupied and obstructed cells atomically on new and existing pieces", () => {
    const first = { userId: "host", characterId: "first", label: "First", initiative: 10 };
    const second = { ...first, characterId: "second", label: "Second" };
    const firstPosition = { x: 0, y: 0 };
    const wall = { x: 10, y: 0 };
    const staged = addTabletopCharacter(empty(), first, firstPosition);
    const scene = { ...staged, state: { ...staged.state,
      lineOfEffectBlockers: [{ id: "wall", start: { x: 12, y: -10 }, end: { x: 12, y: 10 } }],
    } };
    expect(() => addTabletopCharacter(scene, second, firstPosition)).toThrow(/ocupada/);
    expect(() => addTabletopCharacter(scene, second, wall)).toThrow(/barreira/);
    const withSecond = addTabletopCharacter(scene, second);
    const command = { type: "place-existing-piece", participantId: createCharacterEncounterParticipantId("host", "second"),
      expectedVersion: withSecond.version, position: wall } as const;
    expect(() => placeExistingTabletopPiece(withSecond, command)).toThrow(/barreira/);
    expect(() => placeExistingTabletopPiece(withSecond, { ...command, position: firstPosition })).toThrow(/ocupada/);
    expect(() => placeExistingTabletopPiece(withSecond, { ...command, position: { x: 5, y: 0 }, expectedVersion: withSecond.version - 1 })).toThrow(/mudou/);
    expect(placeExistingTabletopPiece(withSecond, { ...command, position: { x: 5, y: 0 } }).state.participants[command.participantId].position)
      .toEqual({ x: 5, y: 0 });
    expect(withSecond.state.participants[command.participantId].position).toBeUndefined();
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
    expect(() => assertTabletopCommand(active, "host", command, true)).not.toThrow();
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

  it.each([[3, true], [16, false]])("inserts a late initiative of %s without interrupting the active actor", (result, thisRound) => {
    const heroId = createCharacterEncounterParticipantId("host", "hero");
    const newcomerId = createCharacterEncounterParticipantId("host", "joiner");
    const profile = (id: string) => ({ id, agility: 0, improvedInitiativeRanks: 0, dodge: 2, awareness: 0 });
    const one = addTabletopCharacter(empty(), { userId: "host", characterId: "hero", label: "Hero", initiative: 10, initiativeProfile: profile(heroId) });
    const active = { ...one, state: startEncounterStateWithInitiative(one.state, () => 10).state };
    const late = addTabletopCharacter(active, { userId: "host", characterId: "joiner", label: "New", initiative: 0, initiativeProfile: profile(newcomerId) });
    const cmd = { type: "join-combat", participantId: newcomerId, expectedVersion: late.version } as const;
    expect(parseTabletopCommand(cmd)).toEqual(cmd);
    expect(() => assertTabletopCommand(late, "guest", cmd)).toThrow();
    expect(() => joinTabletopCombat(late, { ...cmd, expectedVersion: late.version - 1 }, () => result)).toThrow(/mudou/);
    const joined = joinTabletopCombat(late, cmd, () => result);
    expect(joined.state.activeParticipantId).toBe(heroId);
    expect(joined.state.actionsByParticipant[heroId]).toEqual(active.state.actionsByParticipant[heroId]);
    expect(joined.state.participants[newcomerId].initiative).toBe(result);
    expect(joined.state.participants[newcomerId].sceneOnly).toBeUndefined();
    expect(joined.state.actionsByParticipant[newcomerId].standard).toBe(thisRound ? 1 : 0);
    const next = applyEncounterEvent(joined.state, { type: "advance-turn" }).state;
    expect(next.activeParticipantId).toBe(newcomerId);
    expect(next.round).toBe(thisRound ? joined.state.round : joined.state.round + 1);
    expect(() => joinTabletopCombat(joined, { ...cmd, expectedVersion: joined.version }, () => result)).toThrow(/já|não esteja/);
  });

  it("withdraws a placed character without removing its token and restores the existing initiative slot", () => {
    const hero = createCharacterEncounterParticipantId("host", "hero");
    const rider = createCharacterEncounterParticipantId("host", "rider");
    const profile = (id: string, agility: number) => ({ id, agility, dodge: agility, awareness: 0, improvedInitiativeRanks: 0 });
    const one = addTabletopCharacter(empty(), { userId: "host", characterId: "hero", label: "Hero",
      initiative: 0, initiativeProfile: profile(hero, 8) }, { x: 0, y: 0 });
    const two = addTabletopCharacter(one, { userId: "host", characterId: "rider", label: "Rider",
      initiative: 0, initiativeProfile: profile(rider, 0) }, { x: 10, y: 5 });
    const state = startEncounterStateWithInitiative(two.state, () => 8).state;
    const original = { ...two, state: { ...state, actionsByParticipant: {
      ...state.actionsByParticipant, [rider]: { standard: 0, move: 0, free: 0 },
    } } };
    const command = { type: "leave-combat", participantId: rider, expectedVersion: original.version } as const;
    expect(parseTabletopCommand(command)).toEqual(command);
    expect(() => parseTabletopCommand({ ...command, expectedVersion: 0 })).toThrow();
    expect(() => assertTabletopCommand(original, "guest", command)).toThrow();
    expect(() => assertTabletopCommand(original, "host", command, true)).not.toThrow();
    expect(() => leaveTabletopCombat(original, { ...command, expectedVersion: original.version - 1 })).toThrow(/mudou/);
    expect(() => leaveTabletopCombat(original, { ...command, participantId: hero })).toThrow(/Encerre o turno/);
    expect(() => leaveTabletopCombat(two, command)).toThrow(/combate ativo/);
    const left = leaveTabletopCombat(original, command);
    expect(left.version).toBe(original.version + 1);
    expect(left.session).toBe(original.session);
    expect(left.participantUserIds).toBe(original.participantUserIds);
    expect(left.state.participants[rider]).toEqual({ ...original.state.participants[rider], sceneOnly: true, combatWithdrawn: { round: original.state.round } });
    expect(left.state.activeParticipantId).toBe(hero);
    expect(left.state.initiativeOrder).toEqual(original.state.initiativeOrder);
    expect(applyEncounterEvent(left.state, { type: "advance-turn" }).state.activeParticipantId).toBe(hero);
    expect(() => leaveTabletopCombat(left, { ...command, expectedVersion: left.version })).toThrow(/Escolha/);
    const rejoined = joinTabletopCombat(left, { ...command, type: "join-combat", expectedVersion: left.version }, () => {
      throw new Error("withdrawing and returning must not roll initiative again");
    });
    expect(rejoined.state).toEqual(original.state);
    const ended = endTabletopCombat(left, { type: "end-combat", expectedVersion: left.version });
    expect(ended.state.participants[rider].combatWithdrawn).toBeUndefined();
    expect(ended.state.participants[rider].position).toEqual(original.state.participants[rider].position);
  });

  it("restores an upcoming normal turn after withdrawal across surprise and Delay", () => {
    const first = createCharacterEncounterParticipantId("host", "one");
    const second = createCharacterEncounterParticipantId("host", "two");
    const profile = (id: string, agility: number) => ({ id, agility, dodge: agility, awareness: 0, improvedInitiativeRanks: 0 });
    const one = addTabletopCharacter(empty(), { userId: "host", characterId: "one", label: "One", initiative: 0,
      initiativeProfile: profile(first, 5) }, { x: 0, y: 0 });
    const two = addTabletopCharacter(one, { userId: "host", characterId: "two", label: "Two", initiative: 0,
      initiativeProfile: profile(second, 0) }, { x: 10, y: 0 });
    const state = startEncounterStateWithInitiative(two.state, () => 10, [
      { participantId: first, status: "ready" }, { participantId: second, status: "surprised" },
    ]).state;
    expect(state.surpriseRound).toBeDefined();
    const left = leaveTabletopCombat({ ...two, state }, {
      type: "leave-combat", participantId: second, expectedVersion: two.version,
    });
    const normal = applyEncounterEvent(left.state, { type: "advance-turn" }).state;
    expect(normal.surpriseRound).toBeUndefined();
    expect(normal.round).toBeGreaterThan(state.round);
    expect(normal.activeParticipantId).toBe(first);
    expect(normal.actionsByParticipant[second].standard).toBe(0);
    const rejoined = joinTabletopCombat({ ...left, state: normal }, {
      type: "join-combat", participantId: second, expectedVersion: left.version,
    }, () => { throw new Error("must not reroll"); });
    const delayed = applyEncounterEvent(rejoined.state, { type: "delay-turn", participantId: first }).state;
    expect(delayed.activeParticipantId).toBe(second);
    expect(delayed.round).toBe(normal.round);
    expect(delayed.actionsByParticipant[second]).toEqual({ standard: 1, move: 1, free: 1 });
    const spent = applyEncounterEvent(delayed, { type: "spend-action", participantId: second, actionType: "standard" }).state;
    expect(spent.actionsByParticipant[second].standard).toBe(0);
  });

  it("rolls a late tie without changing existing turns or adding a surprise turn", () => {
    const ids = ["hero", "opponent", "late"].map((id) => createCharacterEncounterParticipantId("host", id));
    const add = (state: ReturnType<typeof empty>, label: string, index: number) =>
      addTabletopCharacter(state, { userId: "host", characterId: label, label, initiative: 0,
        initiativeProfile: { id: ids[index], agility: 0, dodge: 0, awareness: 0, improvedInitiativeRanks: 0 } });
    const one = add(empty(), "hero", 0);
    const two = add(one, "opponent", 1);
    const startup = [10, 6];
    const running = { ...two, state: startEncounterStateWithInitiative(two.state, () => startup.shift()!, [
      { participantId: ids[0], status: "ready" }, { participantId: ids[1], status: "surprised" },
    ]).state };
    const scene = add(running, "late", 2);
    const dice = [10, 19, 4];
    const joined = joinTabletopCombat(scene, { type: "join-combat", participantId: ids[2], expectedVersion: scene.version },
      () => dice.shift()!);
    expect(dice).toHaveLength(0);
    expect(joined.state.initiativeOrder).toEqual([ids[2], ids[0], ids[1]]);
    expect(joined.state.surpriseRound).toEqual(running.state.surpriseRound);
    expect(joined.state.actionsByParticipant[ids[2]].standard).toBe(0);
    expect(joined.state.participants[ids[0]]).toEqual(running.state.participants[ids[0]]);
  });

  it("keeps a delayed actor eligible for a Team Attack when a newcomer moves their slot", () => {
    const ids = ["fast", "slow", "new"].map((id) => createCharacterEncounterParticipantId("host", id));
    const add = (scene: ReturnType<typeof empty>, name: string, index: number) =>
      addTabletopCharacter(scene, { userId: "host", characterId: name, label: name, initiative: 0,
        initiativeProfile: { id: ids[index], agility: 0, dodge: 0, awareness: 0, improvedInitiativeRanks: 0 } });
    const rolls = [14, 7];
    const setup = add(add(empty(), "fast", 0), "slow", 1);
    const started = startEncounterStateWithInitiative(setup.state, () => rolls.shift()!).state;
    const delaying = applyEncounterEvent(started, { type: "delay-turn", participantId: ids[0] }).state;
    expect(delaying.activeParticipantId).toBe(ids[1]);
    expect(delaying.delayedTurnsByParticipant?.[ids[0]]?.initiativeIndex).toBe(0);
    const scene = add({ ...setup, state: delaying }, "new", 2);
    const joined = joinTabletopCombat(scene, { type: "join-combat", participantId: ids[2], expectedVersion: scene.version },
      () => 19);
    expect(joined.state.initiativeOrder).toEqual([ids[2], ids[0], ids[1]]);
    expect(joined.state.delayedTurnsByParticipant?.[ids[0]]).toEqual({
      ...delaying.delayedTurnsByParticipant?.[ids[0]], initiativeIndex: 1,
    });
    expect(joined.state.activeParticipantId).toBe(ids[1]);
    const team = applyEncounterEvent(joined.state, {
      type: "spend-team-attack", participantIds: [ids[0], ids[1]], actionType: "standard",
    }).state;
    expect(team.actionsByParticipant[ids[0]].standard).toBe(0);
    expect(team.actionsByParticipant[ids[1]].standard).toBe(0);
  });

  it("gives a second site admin the same table controls, not the former creator", () => {
    const table = empty();
    const remove = { type: "remove-table", expectedVersion: table.version } as const;
    expect(parseTabletopCommand(remove)).toEqual(remove);
    expect(() => assertTabletopCommand(table, table.adminId, remove)).toThrow();
    expect(() => assertTabletopCommand(table, "another-admin", remove, true)).not.toThrow();
    expect(() => removeTabletop(table, { ...remove, expectedVersion: table.version - 1 })).toThrow(/mudou/);
    const removed = removeTabletop(table, remove);
    expect(removed.status).toBe("ended");
    expect(removed.state).toBe(table.state);
    expect(removed.session).toBe(table.session);
    expect(() => assertTabletopCommand(removed, "another-admin", remove, true)).toThrow(/disponível/);
  });

  it("ends initiative without resetting the map, characters, or scene clock, and can start again", () => {
    const scene = addTabletopCharacter(inviteToTabletop(empty(), "guest"),
      { userId: "host", characterId: "lead", label: "Lead", initiative: 10 });
    const guest = addTabletopCharacter(scene, { userId: "guest", characterId: "guest", label: "Guest", initiative: 8 });
    const withObject = addTabletopObject(guest, { type: "add-object", label: "Crate", material: "wood" }, "crate");
    const actorId = createCharacterEncounterParticipantId("host", "lead");
    const guestId = createCharacterEncounterParticipantId("guest", "guest");
    const combat = startEncounterStateWithInitiative(withObject.state, () => 10, undefined, [actorId]).state;
    const positioned = applyEncounterEvent(combat, { type: "set-position", participantId: actorId, position: { x: 3, y: 5 } }).state;
    const roundTwo = applyEncounterEvent(positioned, { type: "advance-turn" }).state;
    const running = { ...withObject, state: roundTwo };
    const cmd = { type: "end-combat", expectedVersion: running.version } as const;
    expect(parseTabletopCommand(cmd)).toEqual(cmd);
    expect(() => parseTabletopCommand({ ...cmd, status: "ended" })).toThrow();
    expect(() => assertTabletopCommand(running, "guest", cmd)).toThrow();
    expect(() => endTabletopCombat(running, { ...cmd, expectedVersion: running.version - 1 })).toThrow(/mudou/);
    const free = endTabletopCombat(running, cmd);
    expect(free).toMatchObject({ id: running.id, status: "active", participantUserIds: ["guest"], version: running.version + 1 });
    expect(free.session).toBe(running.session);
    const session = withObject.session!;
    const actor = session.participants[actorId];
    const modifiers = [
      { id: "aid", participantId: actorId, label: "Aid", value: 2, source: "aid", duration: { kind: "turns", remaining: 1 } },
      { id: "injury", participantId: actorId, label: "Injury", value: -1, source: "damage-resistance" },
      { id: "scene", participantId: actorId, label: "Scene timer", value: 2, source: "gm", duration: { kind: "turns", remaining: 3 } },
    ] as const;
    const adjusted = setSensoryDefenseWindow({
      ...session, participants: { ...session.participants, [actorId]: {
        ...actor, damage: 2, recoverDefenseGuard: true,
        activeDeflect: { powerId: "deflect", targetId: guestId, rank: 2, powerLevel: 10, startedRound: 2 },
        attackTradeoffStance: { maneuver: "defensive", amount: 2 },
        temporaryModifiers: modifiers,
      } },
    }, actorId, { powerId: "sense", maintainedRound: 2 });
    const stopped = endTabletopCombat({ ...running, session: adjusted }, cmd);
    const retained = stopped.session!.participants[actorId];
    expect(retained.attackTradeoffStance).toBeUndefined();
    expect(retained.recoverDefenseGuard).toBeUndefined();
    expect(retained.activeDeflect).toBeUndefined();
    expect(retained.activeSensoryDefense).toBeUndefined();
    expect(retained.conditions.some((condition) => condition.source === "sustained-sensory-defense")).toBe(false);
    expect(retained.temporaryModifiers).toEqual(modifiers.slice(1));
    expect(retained.damage).toBe(2);
    expect(adjusted.participants[actorId].attackTradeoffStance).toBeDefined();
    expect(free.state).toMatchObject({ started: false, round: 2, combatRoundOffset: 2, activeParticipantId: null, actionsByParticipant: {} });
    expect(free.state.participants[actorId].position).toEqual({ x: 3, y: 5 });
    expect(free.state.participants[guestId].sceneOnly).toBeUndefined();
    expect(free.state.participants.crate).toEqual(roundTwo.participants.crate);
    expect(() => endTabletopCombat(free, { ...cmd, expectedVersion: free.version })).toThrow(/ativo/);
    expect(() => applyEncounterEvent(free.state, { type: "advance-turn" })).toThrow(/started/);
    const restarted = startEncounterStateWithInitiative(free.state, () => 10, undefined, [guestId]).state;
    expect(restarted).toMatchObject({ started: true, round: 3, combatRoundOffset: 2, activeParticipantId: guestId });
    expect(restarted.participants[actorId].sceneOnly).toBe(true);
    expect(restarted.participants[actorId].position).toEqual({ x: 3, y: 5 });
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

describe("remove a tabletop piece", () => {
  const twoPlaced = () => {
    const withHero = addTabletopCharacter(inviteToTabletop(empty(), "player"), {
      userId: "player", characterId: "hero", label: "Hero", initiative: 3,
    }, { x: 0, y: 0 });
    return addTabletopCharacter(withHero, {
      userId: "host", characterId: "ally", label: "Ally", initiative: 2,
    }, { x: 10, y: 0 });
  };

  it("does not end or reshuffle combat when removing a non-active combatant", () => {
    const table = twoPlaced();
    const state = applyEncounterEvent(table.state, { type: "start-encounter" }).state;
    const second = state.initiativeOrder.find((id) => id !== state.activeParticipantId)!;
    const result = removeTabletopPiece({ ...table, state }, { type: "remove-piece", participantId: second, expectedVersion: table.version });
    expect(result.state.started).toBe(true);
    expect(result.state.round).toBe(state.round);
    expect(result.state.activeParticipantId).toBe(state.activeParticipantId);
    expect(result.state.initiativeOrder).toEqual(state.initiativeOrder.filter((id) => id !== second));
    expect(result.state.actionsByParticipant[second]).toBeUndefined();
    expect(result.session?.participants[second]).toBeUndefined();
    expect(result.participantUserIds).toEqual(["player"]);
  });

  it("does not restore a feint, set-up grant, or redirect when the same sheet comes back that round", () => {
    const table = twoPlaced();
    const state = applyEncounterEvent(table.state, { type: "start-encounter" }).state;
    const actor = state.activeParticipantId!;
    const target = state.initiativeOrder.find((id) => id !== actor)!;
    const targetPiece = state.participants[target];
    const expiresAfterRound = state.round + 1;
    const source = { ...state, participants: { ...state.participants, [actor]: {
      ...state.participants[actor], feintManeuver: { targetId: target, expiresAfterRound },
    } }, setUpFeints: [
      { sourceId: actor, beneficiaryId: actor, targetId: target, expiresAfterRound },
      { sourceId: target, beneficiaryId: actor, targetId: actor, expiresAfterRound },
      { sourceId: actor, beneficiaryId: target, targetId: actor, expiresAfterRound },
    ], redirectTricks: [{ tricksterId: target, opponentId: actor, attemptRound: state.round, outcome: "backfired" as const }] };
    expect(isVulnerableToFeint(source, actor, target, false)).toBe(true);
    const removed = removeTabletopPiece({ ...table, state: source }, {
      type: "remove-piece", participantId: target, expectedVersion: table.version,
    });
    const returned = addTabletopCharacter(removed, {
      userId: getEncounterParticipantUserId(targetPiece), characterId: targetPiece.characterId!,
      label: targetPiece.label, initiative: targetPiece.initiative,
    }, targetPiece.position);
    expect(returned.state.participants[target]).toBeDefined();
    expect(returned.state.round).toBe(state.round);
    expect(returned.state.activeParticipantId).toBe(actor);
    expect(returned.state.participants[actor].feintManeuver).toBeUndefined();
    expect(returned.state.setUpFeints).toBeUndefined();
    expect(returned.state.redirectTricks).toBeUndefined();
    expect(isVulnerableToFeint(returned.state, actor, target)).toBe(false);
  });

  it("refuses to skip an active turn, and leaves the table untouched", () => {
    const table = twoPlaced();
    const state = applyEncounterEvent(table.state, { type: "start-encounter" }).state;
    expect(state.activeParticipantId).not.toBeNull();
    expect(() => removeTabletopPiece({ ...table, state }, {
      type: "remove-piece", participantId: state.activeParticipantId!, expectedVersion: table.version,
    })).toThrow("Encerre o turno desta ficha");
    expect(state.initiativeOrder).toHaveLength(2);
  });

  it("keeps a manual object in the table's tray without reusing its old position", () => {
    const table = addTabletopObject(empty(), { type: "add-object", label: "Crate", material: "wood" }, "crate");
    const positioned = placeExistingTabletopPiece(table, {
      type: "place-existing-piece", participantId: "crate", position: { x: 0, y: 0 }, expectedVersion: table.version,
    });
    const removed = removeTabletopPiece(positioned, { type: "remove-piece", participantId: "crate", expectedVersion: positioned.version });
    expect(removed.state.participants.crate).not.toHaveProperty("position");
    expect(removed.session!.participants.crate).toEqual(positioned.session!.participants.crate);
    expect(() => removeTabletopPiece(removed, { type: "remove-piece", participantId: "crate", expectedVersion: removed.version })).toThrow();
    expect(placeExistingTabletopPiece(removed, {
      type: "place-existing-piece", participantId: "crate", position: { x: 5, y: 0 }, expectedVersion: removed.version,
    }).state.participants.crate.position).toEqual({ x: 5, y: 0 });
  });
});
