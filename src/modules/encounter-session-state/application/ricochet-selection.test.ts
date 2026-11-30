import { expect, it } from "vitest";
import { parseRicochetSelection } from "./ricochet-selection";

it("accepts exact versioned map points without trusting rank, path length or a result", () => {
  const row = { surfaceId: "north", point: { x: 4, y: 3 } };
  const command = { expectedVersion: 2, waypoints: [row] };
  expect(parseRicochetSelection(command)).toEqual(command);
  for (const bad of [
    { ...command, distanceFeet: 2 }, { ...command, expectedVersion: "2" },
    { ...command, waypoints: [{ ...row, rank: 99 }] },
    { ...command, waypoints: [{ ...row, point: { x: 4.5, y: 3 } }] },
    { ...command, waypoints: [] },
  ]) expect(() => parseRicochetSelection(bad)).toThrow(/inválida/);
});
