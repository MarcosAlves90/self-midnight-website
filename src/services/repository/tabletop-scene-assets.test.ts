import { describe, expect, it } from "vitest";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { canTakeInitiativeTurn } from "@/modules/encounter-state/domain/scene-summon-readiness";
import { sceneObjectParticipantId } from "@/modules/encounter-state/domain/tabletop-scene-assets";
import { createEncounterDocument, duplicateEncounterDocument } from "./encounter-repo";
import { assertTabletopCommand, parseTabletopCommand, removeTabletopPiece } from "./tabletop-roster";
import { applyTabletopSceneAssetCommand } from "./tabletop-scene-assets";

const table = () => createEncounterDocument({ title: "Mesa", tabletop: true, participants: [] }, "table-a", "gm");
const position = { x: 5, y: 5 };

describe("table-local assets", () => {
  it("stores an object before placing it and uses the existing material resistance rules", () => {
    const base = table();
    const stored = applyTabletopSceneAssetCommand(base, {
      type: "create-scene-asset", draft: { kind: "object", label: "Baú", material: "wood" }, expectedVersion: 1,
    }, "chest");
    expect(stored.state.participants).toEqual({});
    expect(stored.state.tabletopAssets?.library).toEqual([{ kind: "object", label: "Baú", material: "wood", id: "chest" }]);
    const placed = applyTabletopSceneAssetCommand(stored, {
      type: "place-scene-asset", assetId: "chest", expectedVersion: 2, position,
    }, "ignore");
    expect(placed.state.participants[sceneObjectParticipantId("chest")]).toMatchObject({ kind: "object", label: "Baú", position });
    expect(canTakeInitiativeTurn(placed.state, sceneObjectParticipantId("chest"))).toBe(false);
    expect(placed.state.tabletopAssets?.library).toEqual(stored.state.tabletopAssets?.library);
    expect(placed.session?.participants[sceneObjectParticipantId("chest")]).toMatchObject({
      kind: "object", objectProfile: { material: "wood", baseToughness: 3 },
    });
    expect(() => applyTabletopSceneAssetCommand(placed, {
      type: "place-scene-asset", assetId: "chest", expectedVersion: 3, position: { x: 10, y: 10 },
    }, "another")).toThrow("não está mais disponível");
  });
  it("returns a parked object to its reusable library without replacing its session record", () => {
    const stored = applyTabletopSceneAssetCommand(table(), {
      type: "create-scene-asset", draft: { kind: "object", label: "Coluna", material: "stone" }, expectedVersion: 1,
    }, "column");
    const placed = applyTabletopSceneAssetCommand(stored, {
      type: "place-scene-asset", assetId: "column", expectedVersion: 2, position,
    }, "ignore");
    const participantId = sceneObjectParticipantId("column");
    const parked = removeTabletopPiece(placed, { type: "remove-piece", participantId, expectedVersion: 3 });
    expect(parked.state.participants[participantId]?.position).toBeUndefined();
    expect(parked.state.tabletopAssets?.library).toEqual(stored.state.tabletopAssets?.library);
    const nextPosition = { x: 10, y: 5 };
    const restored = applyTabletopSceneAssetCommand(parked, {
      type: "place-scene-asset", assetId: "column", expectedVersion: 4, position: nextPosition,
    }, "unused");
    expect(Object.keys(restored.state.participants)).toEqual([participantId]);
    expect(restored.state.participants[participantId]?.position).toEqual(nextPosition);
    expect(restored.session).toBe(placed.session);
  });
  it("does not register a mount or annotation for combat or stack markers in the same cell", () => {
    const stored = applyTabletopSceneAssetCommand(table(), {
      type: "create-scene-asset", draft: { kind: "mount", label: "Moto cenográfica" }, expectedVersion: 1,
    }, "motorcycle");
    const mounted = applyTabletopSceneAssetCommand(stored, {
      type: "place-scene-asset", assetId: "motorcycle", expectedVersion: 2, position,
    }, "motorcycle-marker");
    expect(() => applyTabletopSceneAssetCommand(mounted, {
      type: "place-scene-note", color: "pink", expectedVersion: 3, position,
    }, "note-one")).toThrow("já tem um marcador");
    const notePosition = { x: 15, y: 5 };
    const noted = applyTabletopSceneAssetCommand(mounted, {
      type: "place-scene-note", color: "pink", expectedVersion: 3, position: notePosition,
    }, "note-one");
    const edited = applyTabletopSceneAssetCommand(noted, {
      type: "edit-scene-note", markerId: "note-one", text: "Portão norte", expectedVersion: 4,
    }, "ignore");
    expect(edited.state.participants).toEqual({});
    expect(edited.session).toBe(stored.session);
    expect(edited.state.initiativeOrder).toEqual([]);
    expect(edited.state.tabletopAssets?.markers).toEqual([
      { id: "motorcycle-marker", kind: "mount", position, assetId: "motorcycle" },
      { id: "note-one", kind: "note", color: "pink", position: notePosition, text: "Portão norte" },
    ]);
    const removed = applyTabletopSceneAssetCommand(edited, {
      type: "remove-scene-marker", markerId: "motorcycle-marker", expectedVersion: 5,
    }, "ignore");
    expect(removed.state.tabletopAssets?.library).toEqual(stored.state.tabletopAssets?.library);
    expect(removed.state.tabletopAssets?.markers).toHaveLength(1);
    expect(duplicateEncounterDocument(removed, "other", { title: "Outro" }).state.tabletopAssets)
      .toEqual(removed.state.tabletopAssets);
  });
  it("keeps assets through encounter events and rejects concurrent or cross-table references", () => {
    const fresh = applyTabletopSceneAssetCommand(table(), {
      type: "place-scene-note", color: "blue", expectedVersion: 1, position,
    }, "note");
    const eventState = applyEncounterEvent(fresh.state, { type: "add-participant", participant: {
      id: "npc", label: "NPC", initiative: 0, kind: "object",
    } }).state;
    expect(eventState.tabletopAssets).toEqual(fresh.state.tabletopAssets);
    expect(() => applyTabletopSceneAssetCommand(fresh, {
      type: "edit-scene-note", markerId: "note", text: "Desatualizada", expectedVersion: 1,
    }, "ignore")).toThrow("A mesa mudou");
    expect(() => applyTabletopSceneAssetCommand(table(), {
      type: "remove-scene-marker", markerId: "note", expectedVersion: 1,
    }, "ignore")).toThrow("não existe nesta mesa");
  });
  it("lets a GM create a note but disallows an ordinary participant", () => {
    const base = { ...table(), participantUserIds: ["player"] };
    const command = parseTabletopCommand({ type: "place-scene-note", color: "green", position, expectedVersion: 1 });
    expect(() => assertTabletopCommand(base, "player", command)).toThrow("não tem permissão");
    expect(() => assertTabletopCommand(base, "gm", command, true)).not.toThrow();
  });
  it.each([
    { type: "place-scene-note", color: "transparent", position, expectedVersion: 1 },
    { type: "place-scene-note", color: "pink", position: { x: 2, y: 5 }, expectedVersion: 1 },
    { type: "place-scene-note", color: "pink", position },
    { type: "create-scene-asset", draft: { kind: "object", label: "Objeto", material: "super-alloy" }, expectedVersion: 1 },
    { type: "create-scene-asset", draft: { kind: "mount", label: "Moto", speed: 7 }, expectedVersion: 1 },
    { type: "edit-scene-note", markerId: "note", text: "x".repeat(401), expectedVersion: 1 },
  ])("rejects malformed asset input %#", (command) => {
    expect(() => parseTabletopCommand(command)).toThrow("inválida");
  });
});

it("moves an exact note instance and rejects collisions and stale writes without touching its sibling", () => {
  const one = applyTabletopSceneAssetCommand(table(), {
    type: "place-scene-note", color: "pink", position, expectedVersion: 1,
  }, "note-one");
  const two = applyTabletopSceneAssetCommand(one, {
    type: "place-scene-note", color: "pink", position: { x: 15, y: 5 }, expectedVersion: 2,
  }, "note-two");
  const command = {
    type: "move-scene-marker" as const, markerId: "note-one", position: { x: 25, y: 10 }, expectedVersion: two.version,
  };
  expect(() => assertTabletopCommand({ ...two, participantUserIds: ["guest"] }, "guest", command)).toThrow();
  expect(() => applyTabletopSceneAssetCommand(two, { ...command, position: { x: 15, y: 5 } }, "unused")).toThrow();
  expect(() => applyTabletopSceneAssetCommand(two, { ...command, expectedVersion: one.version }, "unused")).toThrow();
  expect(() => parseTabletopCommand({ ...command, position: { x: 1, y: 2 } })).toThrow();
  const moved = applyTabletopSceneAssetCommand(two, parseTabletopCommand(command) as typeof command, "unused");
  expect(moved.state.tabletopAssets?.markers).toEqual([
    { id: "note-one", kind: "note", color: "pink", position: command.position, text: "" },
    { id: "note-two", kind: "note", color: "pink", position: { x: 15, y: 5 }, text: "" },
  ]);
  expect(moved.participantUserIds).toEqual(two.participantUserIds);
  expect(moved.session).toBe(two.session);
});

it("blocks moving or editing a locked note until its canonical unlock", () => {
  const note = applyTabletopSceneAssetCommand(table(), { type: "place-scene-note", color: "pink", position, expectedVersion: 1 }, "note");
  const lock = parseTabletopCommand({ type: "set-scene-marker-position-lock", markerId: "note", locked: true, expectedVersion: 2 });
  const auth = { ...note, participantUserIds: ["player"] };
  expect(() => assertTabletopCommand(auth, "player", lock)).toThrow("não tem permissão");
  expect(() => assertTabletopCommand(auth, "gm", lock, true)).not.toThrow();
  if (lock.type !== "set-scene-marker-position-lock") throw new Error("Expected marker lock");
  const locked = applyTabletopSceneAssetCommand(note, lock, "unused");
  const move = { type: "move-scene-marker", markerId: "note", position: { x: 20, y: 10 }, expectedVersion: 3 } as const;
  expect(() => applyTabletopSceneAssetCommand(locked, move, "unused")).toThrow("travada");
  const edit = { type: "edit-scene-note", markerId: "note", text: "Mapa", expectedVersion: 3 } as const;
  expect(() => applyTabletopSceneAssetCommand(locked, edit, "unused")).toThrow("Destrave");
  expect(locked.state.tabletopAssets?.markers).toMatchObject([{ position, positionLocked: true, text: "" }]);
  const unlocked = applyTabletopSceneAssetCommand(locked, { ...lock, locked: false, expectedVersion: 3 }, "unused");
  expect(() => applyTabletopSceneAssetCommand(unlocked, edit, "unused")).toThrow("A mesa mudou");
  const edited = applyTabletopSceneAssetCommand(unlocked, { ...edit, expectedVersion: 4 }, "unused");
  expect(edited.state.tabletopAssets?.markers).toMatchObject([{ position, text: "Mapa" }]);
  expect(applyTabletopSceneAssetCommand(edited, { ...move, expectedVersion: 5 }, "unused").state.tabletopAssets?.markers).toMatchObject([{ position: move.position }]);
});

it("commits validated note typography and background without moving the note", () => {
  const input = { type: "place-scene-note", color: "yellow", position, expectedVersion: 1,
    text: " Entrada\r\n Norte ", style: { size: 3.5, fontSize: 18 } };
  const command = parseTabletopCommand(input);
  if (command.type !== "place-scene-note") throw Error("Expected note placement");
  const placed = applyTabletopSceneAssetCommand(table(), command, "sticky");
  expect(placed.version).toBe(2);
  expect(placed.state.tabletopAssets?.markers).toEqual([{
    id: "sticky", kind: "note", position, color: "yellow", text: "Entrada\n Norte", style: input.style,
  }]);
  const edit = parseTabletopCommand({ type: "edit-scene-note", markerId: "sticky", text: "Entrada\n Norte",
    color: "pink", style: { size: 4, fontSize: 18, color: "#AABBCC", bold: true, italic: true, align: "right" }, expectedVersion: 2 });
  if (edit.type !== "edit-scene-note") throw Error("Expected note edit");
  const updated = applyTabletopSceneAssetCommand(placed, edit, "unused");
  expect(updated.state.tabletopAssets?.markers[0]).toMatchObject({
    position, color: "pink", style: { size: 4, fontSize: 18, color: "#aabbcc", bold: true, italic: true, align: "right" },
  });
  expect(applyTabletopSceneAssetCommand(updated, { ...edit, expectedVersion: 3 }, "unused")).toBe(updated);
  expect(() => applyTabletopSceneAssetCommand(updated, edit, "unused")).toThrow("A mesa mudou");
  expect(() => parseTabletopCommand({ ...input, style: { ...input.style, bold: "true" } })).toThrow("inválida");
  expect(() => parseTabletopCommand({ ...input, style: { ...input.style, align: "justify" } })).toThrow("inválida");
  expect(() => parseTabletopCommand({ ...input, text: " \n " })).toThrow("inválida");
  expect(() => parseTabletopCommand({ ...input, style: { size: 3.333, fontSize: 18 } })).toThrow("inválida");
  expect(() => parseTabletopCommand({ ...input, style: { size: 4, fontSize: 180 } })).toThrow("inválida");
});
