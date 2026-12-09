import { expect, it } from "vitest";
import { assertEncounterMutationAllowed, EncounterMutationBlockedError, InterposePendingError } from "./interpose-mutation-policy";

it("blocks writes to a paused adventure map with the existing conflict-handler contract", () => {
  const paused = { standaloneAdventure: { id: "story", paused: true } };
  expect(() => assertEncounterMutationAllowed(paused)).toThrow(EncounterMutationBlockedError);
  expect(() => assertEncounterMutationAllowed(paused)).toThrow(InterposePendingError);
  expect(() => assertEncounterMutationAllowed(paused)).toThrow(/Ative este mapa/);
  expect(() => assertEncounterMutationAllowed({ standaloneAdventure: { id: "story", paused: false } })).not.toThrow();
  expect(() => assertEncounterMutationAllowed({})).not.toThrow();
});
