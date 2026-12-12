import { describe, expect, it } from "vitest";
import { maxMapStrokePoints, parseMapArtCommand, parseMapArtPoint } from "./tabletop-map-art";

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
