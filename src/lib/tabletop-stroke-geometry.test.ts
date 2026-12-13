import { expect, it } from "vitest";
import { parseMapArtCommand, placeStroke, strokeFrame, type MapArtStroke } from "./tabletop-map-art";
import { strokePaintGeometry } from "./tabletop-stroke-geometry";

it.each([
  [[0, 0], [3, 0]], [[0, 0], [0, 3]], [[0, 0], [3, 2]], [[0, 0], [3, 2], [0, 0]],
  [[0, 0], [0, 0]],
])("scales brush edges and hit bounds alongside the original centerline (%j)", (...coords) => {
  const stroke: MapArtStroke = { id: "ink", brush: { width: 12 }, points: coords.map(([x, y]) => ({ x, y })) };
  const raw = strokeFrame(stroke);
  for (const scale of [0.5, 1, 2]) {
    const resized = { ...raw, width: raw.width * scale };
    const committed = placeStroke(stroke, resized)!;
    const actual = strokeFrame(committed);
    const geometry = strokePaintGeometry(committed, actual, 64);
    expect(committed.points).toBe(stroke.points);
    expect(geometry.ink).toBe(12 * scale);
    expect(strokePaintGeometry(committed, actual, 32).ink).toBe(geometry.ink);
    const lengthX = Math.max(...stroke.points.map(({ x }) => x)) - raw.x;
    const lengthY = Math.max(...stroke.points.map(({ y }) => y)) - raw.y;
    expect(geometry.frame.width * 64).toBeCloseTo(lengthX * scale * 64 + geometry.ink);
    expect(geometry.frame.height * 64).toBeCloseTo(lengthY * scale * 64 + geometry.ink);
    expect(geometry.frame.x + geometry.ink / 128).toBeCloseTo(raw.x);
    expect(geometry.frame.y + geometry.ink / 128).toBeCloseTo(raw.y);
    expect(geometry.dot).toBe(lengthX === 0 && lengthY === 0);
  }
});

it("admits a half-size vertical placement without changing legacy source coordinates", () => {
  const payload = { type: "place-object", target: { kind: "stroke", id: "line", revision: 0 },
    placement: { x: -1, y: 0, width: 0.125 } };
  expect(parseMapArtCommand(payload)).toEqual(payload);
  expect(parseMapArtCommand({ ...payload, placement: { ...payload.placement, width: 0.001 } })).toBeNull();
});

it("keeps extreme ink widths bounded independently of viewport zoom", () => {
  const source: MapArtStroke = { id: "line", brush: { width: 16 }, points: [{ x: 0, y: 0 }, { x: 5, y: 0 }] };
  const frame = strokeFrame(source);
  expect(strokePaintGeometry(source, { ...frame, width: 0.01 }, 64).ink).toBe(0.5);
  expect(strokePaintGeometry(source, { ...frame, width: 4096 }, 32).ink).toBe(64);
});
