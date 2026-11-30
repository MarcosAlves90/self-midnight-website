import { expect, it } from "vitest";
import { parseSensoryEncounterCommand } from "./sensory-encounter-command";

const who = { actorId: "hero", powerId: "source", expectedVersion: 4 };

it("parses a single exact remote position and refuses smuggled geometry", () => {
  expect(parseSensoryEncounterCommand({ ...who, kind: "set-remote-origin", origin: { x: 10, y: -4 } }))
    .toMatchObject({ origin: { x: 10, y: -4 } });
  expect(() => parseSensoryEncounterCommand({ ...who, kind: "set-remote-origin", origin: { x: 10, y: 2, z: 5 } })).toThrow();
});

it("accepts content only for point-to-point Communication, never a caller-defined audience", () => {
  const base = { ...who, kind: "communicate", targetId: "other", accepts: true, sharedLanguage: true,
    channel: "clear", message: "  no cais   " };
  expect(parseSensoryEncounterCommand(base)).toMatchObject({ message: "no cais", targetId: "other" });
  expect(() => parseSensoryEncounterCommand({ ...base, ownerId: "unverified" })).toThrow();
  expect(() => parseSensoryEncounterCommand({ ...base, audience: ["other", "guest"] })).toThrow();
  expect(() => parseSensoryEncounterCommand({ ...base, targetId: "hero" })).toThrow();
  expect(() => parseSensoryEncounterCommand({ ...base, message: "\u001b" })).toThrow();
});

it("binds Mind Reading to one sense/target and accepts neither dice nor a result from the caller", () => {
  const base = { ...who, kind: "read-mind", targetId: "other", observedSenseId: "normal-sight", path: "clear" };
  expect(parseSensoryEncounterCommand(base)).toMatchObject({ observedSenseId: "normal-sight" });
  expect(() => parseSensoryEncounterCommand({ ...base, will: 0 })).toThrow();
  expect(() => parseSensoryEncounterCommand({ ...base, contact: "memory" })).toThrow();
  expect(() => parseSensoryEncounterCommand({ ...base, actorId: "__proto__" })).toThrow();
  expect(() => parseSensoryEncounterCommand({ ...base, expectedVersion: 0 })).toThrow();
});

it("requires the GM to attest perception of a region rather than accept inferred Illusion geometry", () => {
  const base = { ...who, kind: "set-illusion", volumeRank: 4, shape: "static", perceivedRegion: true };
  expect(parseSensoryEncounterCommand(base)).toMatchObject({ volumeRank: 4, perceivedRegion: true });
  expect(() => parseSensoryEncounterCommand({ ...base, perceivedRegion: false })).toThrow();
  expect(() => parseSensoryEncounterCommand({ ...base, physicalBlocker: true })).toThrow();
});
