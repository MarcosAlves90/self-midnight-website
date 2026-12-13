import { describe, expect, it } from "vitest";
import { canPlaceMapArt, mapArtTextWidth, maxMapStrokePoints, maxMapTextLength, parseMapArtCommand, parseMapArtPoint, setMapArtPositionLock } from "./tabletop-map-art";

describe("table art contract", () => {
  it("stabilizes world coordinates without mapping them to rounded grid cells", () => {
    expect(parseMapArtPoint({ x: 1.519, y: -0.004 })).toEqual({ x: 1.52, y: -0 });
    for (const x of [Infinity, NaN, "7", 2048.01]) expect(parseMapArtPoint({ x, y: 0 })).toBeNull();
  });

  it("accepts pointer and drawing commands but discards unrecognized properties", () => {
    expect(parseMapArtCommand({ type: "pointer", point: { x: -2.12, y: 1.333 }, expiresAt: 0 })).toEqual({
      type: "pointer", point: { x: -2.12, y: 1.33 },
    });
    expect(parseMapArtCommand({ type: "clear-drawing", foo: "bar" })).toEqual({ type: "clear-drawing" });
  });

  it("limits points per stroke and rejects invalid geometry", () => {
    const points = Array.from({ length: maxMapStrokePoints }, (_, i) => ({ x: i, y: i }));
    const stroke = { id: "map-mark", points };
    expect(parseMapArtCommand({ type: "stroke", stroke })).toEqual({ type: "stroke", stroke });
    for (const invalid of [points.slice(0, 1), [...points, points[0]], [points[0], { x: 0, y: Infinity }]]) {
      expect(parseMapArtCommand({ type: "stroke", stroke: { id: stroke.id, points: invalid } })).toBeNull();
    }
  });
});

it("requires an explicit boolean and a versioned art target for position locks", () => {
  const target = { kind: "image", id: "map", revision: 0 };
  const command = { type: "set-object-position-lock", target, locked: false };
  expect(parseMapArtCommand(command)).toEqual(command);
  expect(parseMapArtCommand({ ...command, locked: "false" })).toBeNull();
  expect(parseMapArtCommand({ ...command, target: { ...target, revision: -1 } })).toBeNull();
  expect(parseMapArtCommand({ ...command, target: { ...target, kind: "token" } })).toBeNull();
});

it("normalizes valid brush fields and rejects invalid colors and widths", () => {
  const stroke = { id: "styled", points: [{ x: 0, y: 0 }, { x: 2, y: 3 }] };
  const command = (brush: unknown) => parseMapArtCommand({ type: "stroke", stroke: { ...stroke, brush } });
  expect(command({ color: "#F87171", width: 12, other: "ignore" })).toEqual({
    type: "stroke", stroke: { ...stroke, brush: { color: "#f87171", width: 12 } },
  });
  expect(command({ width: 2 })).toEqual({ type: "stroke", stroke: { ...stroke, brush: { width: 2 } } });
  for (const brush of [null, {}, {width: 0}, {width: 17}, {width: 1.5}, {width: Infinity}, {width: "4"}, {width: 4, color: "#123"}, {width: 4, color: "url(test)"}]) {
    expect(command(brush)).toBeNull();
  }
});

it("preserves plain text and canonical coordinates without accepting empty or unbounded labels", () => {
  const command = { type: "create-text", id: "room-1", text: " Sala <central>\r\n Entrada ✨ ", anchor: { x: -1.255, y: 2 } };
  expect(parseMapArtCommand(command)).toEqual({
    ...command, anchor: { x: -1.25, y: 2 }, text: "Sala <central>\n Entrada ✨",
  });
  expect(parseMapArtCommand({ ...command, text: "é".repeat(maxMapTextLength) })).not.toBeNull();
  for (const text of ["", " \t\n ", "x".repeat(maxMapTextLength + 1), "a\u0000b", { label: "Sala" }]) {
    expect(parseMapArtCommand({ ...command, text })).toBeNull();
  }
  expect(parseMapArtCommand({ ...command, anchor: { x: 2049, y: 0 } })).toBeNull();
  expect(parseMapArtCommand({ ...command, id: "not/an/id" })).toBeNull();
});

it("requires a text revision for edit and preserves the same lock semantics for text movement", () => {
  const target = { kind: "text", id: "room-1", revision: 3 };
  const edit = { type: "edit-text", target, text: "North Hall" };
  expect(parseMapArtCommand(edit)).toEqual(edit);
  expect(parseMapArtCommand({ ...edit, target: { ...target, kind: "stroke" } })).toBeNull();
  expect(parseMapArtCommand({ ...edit, target: { ...target, revision: undefined } })).toBeNull();
  const anchor = { x: -2, y: 3 };
  const place = { type: "place-object", target, placement: { ...anchor, width: 99 } };
  expect(parseMapArtCommand(place)).toEqual({ ...place, placement: { ...anchor, width: mapArtTextWidth } });
  const locked = setMapArtPositionLock({ id: target.id, revision: target.revision, anchor, text: edit.text }, true);
  expect(locked.revision).toBe(4);
  expect(canPlaceMapArt(locked, { x: -2, y: 3 })).toBe(true);
  expect(canPlaceMapArt(locked, { x: -1, y: 3 })).toBe(false);
});

it("accepts bounded label styles while preserving the legacy text command shape", () => {
  const base = { type: "create-text", id: "styled", anchor: { x: 2, y: -2 }, text: "Entrada" };
  expect(parseMapArtCommand(base)).toEqual(base);
  expect(parseMapArtCommand({ ...base, style: { fontSize: 20, color: "#ABCDEF" } })).toEqual({
    ...base, style: { fontSize: 20, color: "#abcdef" },
  });
  for (const style of [{ fontSize: 2000 }, { fontSize: 14, color: "url(something)" },
    { fontSize: 14, color: "#abc" }, { fontSize: 14, shadow: true }, []]) {
    expect(parseMapArtCommand({ ...base, style })).toBeNull();
  }
});
