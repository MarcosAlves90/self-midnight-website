import { expect, it } from "vitest";
import { parseTabletopGroupCommand, projectTabletopGroups, type GroupMemberStamp } from "@/lib/tabletop-groups";
import { applyEncounterEvent } from "@/modules/encounter-state";
import { createEncounterDocument } from "./encounter-repo";
import { listGroupableCanvasMembers, planTabletopGroupMove, type CanvasGroupBoard } from "./tabletop-group-plan";

const initial = [{ x: 5, y: 10 }, { x: 10, y: 25 }, { x: 20, y: 10 }];
function board(): CanvasGroupBoard {
  let document = createEncounterDocument({ title: "Fixture", tabletop: true, participants: [] }, "fixture", "gm");
  for (const [index, position] of initial.entries()) {
    document = { ...document, state: applyEncounterEvent(document.state, { type: "add-participant",
      participant: { id: "token-" + index, label: "Token " + index, initiative: index, position } }).state };
  }
  return {
    encounter: { ...document, state: { ...document.state, tabletopAssets: {
      library: [], markers: [{ kind: "note", id: "marker", position: { x: 5, y: -5 }, color: "yellow", text: "Note" }],
    } } },
    images: [{ id: "image", width: 100, height: 50, placement: { x: 4, y: 6, width: 8 } }],
    strokes: [{ id: "stroke", points: [{ x: 0, y: 1 }, { x: 2, y: 2 }] }],
    texts: [{ id: "text", text: "Arquivo", anchor: { x: -1, y: 3 }, revision: 7 }],
  };
}
function pick(source: CanvasGroupBoard, ...keys: string[]): GroupMemberStamp[] {
  const inventory = listGroupableCanvasMembers(source);
  return keys.map((key) => inventory.get(key)!);
}

it("moves three tokens by exactly the same offset without changing initiative or identity", () => {
  const source = board();
  const expected = pick(source, "participant:token-0", "participant:token-1", "participant:token-2");
  const result = planTabletopGroupMove(source, expected, { columns: 3, rows: -2 });
  expect(result.encounter.state.initiativeOrder).toEqual(source.encounter.state.initiativeOrder);
  for (const [index, { x, y }] of initial.entries()) {
    const id = "token-" + index;
    expect(result.encounter.state.participants[id]).toMatchObject({ id, position: { x: x + 15, y: y - 10 } });
    expect(source.encounter.state.participants[id].position).toEqual(initial[index]);
  }
});

it("translates mixed artwork and a note without changing their content, dimensions or relative offsets", () => {
  const source = board();
  const result = planTabletopGroupMove(source, pick(source, "marker:marker", "image:image", "stroke:stroke", "text:text"), { columns: 2, rows: -3 });
  expect(result.encounter.state.tabletopAssets?.markers).toMatchObject([{ id: "marker", position: { x: 15, y: -20 }, text: "Note" }]);
  expect(result.images).toEqual([{ ...source.images[0], placement: { x: 6, y: 3, width: 8 }, revision: 1 }]);
  expect(result.texts).toEqual([{ id: "text", text: "Arquivo", anchor: { x: 1, y: 0 }, revision: 8 }]);
  expect(result.strokes).toEqual([{ ...source.strokes[0], placement: { x: 2, y: -2, width: 2 }, revision: 1 }]);
});

it("rejects locks, stale artwork and invalid coordinates without mutating any member", () => {
  const source = board();
  const fresh = pick(source, "participant:token-0", "text:text");
  const locked = { ...source, texts: [{ ...source.texts[0], positionLocked: true as const }] };
  expect(() => planTabletopGroupMove(locked, fresh, { columns: 1, rows: 0 })).toThrow(/travada/);
  expect(() => planTabletopGroupMove(source, [fresh[0], { ...fresh[1], revision: 6 }], { columns: 1, rows: 0 })).toThrow(/mudaram/);
  expect(() => planTabletopGroupMove(source, fresh, { columns: 3000, rows: 0 })).toThrow(/limites/);
  expect(source.encounter.state.participants["token-0"].position).toEqual(initial[0]);
  expect(source.texts[0].anchor).toEqual({ x: -1, y: 3 });
});

it("allows a marker to enter a sibling's old position but rejects an external occupied position", () => {
  const source = board();
  const asset = source.encounter.state.tabletopAssets!;
  const other = { ...asset.markers[0], id: "other", position: { x: 10, y: -5 } };
  source.encounter = { ...source.encounter, state: { ...source.encounter.state, tabletopAssets: {
    ...asset, markers: [...asset.markers, other],
  } } };
  expect(() => planTabletopGroupMove(source, pick(source, "marker:marker", "participant:token-0"), { columns: 1, rows: 0 })).toThrow(/marcador/);
  const result = planTabletopGroupMove(source, pick(source, "marker:marker", "marker:other"), { columns: 1, rows: 0 });
  expect(result.encounter.state.tabletopAssets?.markers.map(({ position }) => position)).toEqual([{ x: 10, y: -5 }, { x: 15, y: -5 }]);
});

it("allows only distinct placed references and omits a group if even one member disappears", () => {
  const a = { kind: "participant", id: "a", revision: 1 };
  const b = { kind: "text", id: "b", revision: 0 };
  expect(parseTabletopGroupCommand({ type: "group", expectedVersion: 1, members: [a, b] })).toBeTruthy();
  expect(parseTabletopGroupCommand({ type: "group", expectedVersion: 1, members: [a, a] })).toBeUndefined();
  expect(parseTabletopGroupCommand({ type: "group", expectedVersion: 1, members: [a, { ...b, kind: "group" }] })).toBeUndefined();
  const groups = [{ id: "group", members: [a, b] }];
  expect(projectTabletopGroups(groups, new Set(["participant:a"]))).toEqual([]);
  expect(projectTabletopGroups(groups, new Set(["participant:a", "text:b"]))).toEqual([{ id: "group", members: [
    { kind: "participant", id: "a" }, { kind: "text", id: "b" },
  ] }]);
});

it("uses a styled sticky note's square footprint and preserves styling in a mixed move", () => {
  const source = board();
  const assets = source.encounter.state.tabletopAssets!;
  const marker = assets.markers[0];
  if (marker.kind !== "note") throw Error("Expected fixture note");
  const style = { size: 5, fontSize: 20 };
  source.encounter = { ...source.encounter, state: { ...source.encounter.state, tabletopAssets: {
    ...assets, markers: [{ ...marker, style }],
  } } };
  source.texts = [{ ...source.texts[0], style: { fontSize: 24, color: "#86efac" } }];
  expect(listGroupableCanvasMembers(source).get("marker:marker")?.artSize).toEqual({ width: 5, height: 5 });
  const moved = planTabletopGroupMove(source, pick(source, "marker:marker", "text:text"), { columns: -1, rows: 2 });
  expect(moved.encounter.state.tabletopAssets?.markers[0]).toMatchObject({ position: { x: 0, y: 5 }, style });
  expect(moved.texts[0]).toMatchObject({ anchor: { x: -2, y: 5 }, style: { fontSize: 24, color: "#86efac" } });
});
