/* @vitest-environment jsdom */
import { afterEach, expect, it } from "vitest";
import { activateEnvironmentCommand, sceneEnvironmentFixture } from "@/modules/encounter-session-state/application/scene-environment.fixture";
import { LocalEncounterRepository, resetLocalEncounterRepositoryForTests } from "./local-encounter-repo";

afterEach(() => {
  localStorage.clear();
  resetLocalEncounterRepositoryForTests();
});

it("checks local ownership and persists only the realized Environment field", async () => {
  const { actor, record } = sceneEnvironmentFixture();
  localStorage.setItem("midnight-local-characters:actor", JSON.stringify([actor]));
  localStorage.setItem("midnight-local-encounters", JSON.stringify([record]));
  await expect(new LocalEncounterRepository("holder", false).applyEvent(record.id, activateEnvironmentCommand))
    .rejects.toThrow(/titular/);
  await expect(new LocalEncounterRepository("outsider", true).applyEvent(record.id, activateEnvironmentCommand))
    .rejects.toThrow(/titular/);
  const player = new LocalEncounterRepository("actor", false);
  const saved = await player.applyEvent(record.id, activateEnvironmentCommand);
  expect(saved.version).toBe(5);
  expect(saved.state.activeSceneEnvironment).toMatchObject([{ powerId: "weather", rank: 1, tier: 2 }]);
  expect(JSON.parse(localStorage.getItem("midnight-local-encounters")!)[0].state.activeSceneEnvironment)
    .toEqual(saved.state.activeSceneEnvironment);
});
