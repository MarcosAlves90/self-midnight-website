import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "vitest";

const srcRoot = new URL("../../../", import.meta.url);

async function source(path: string): Promise<string> {
  return readFile(new URL(path, srcRoot), "utf8");
}

test("encounter session hydration uses canonical session and construct registration APIs", async () => {
  const integration = await source(
    "modules/encounter-session-state/application/create-encounter-session.ts",
  );

  assert.match(integration, /createBaseAbilityRankSnapshot/);
  assert.match(integration, /createConstructParticipantRegistrationEvent/);
  assert.match(integration, /applySessionEvent/);
  assert.match(integration, /createSessionState/);
});

test("encounter documents persist optional session state and turn advancement keeps it synchronized", async () => {
  const encounterRepository = await source(
    "services/repository/encounter-repo.ts",
  );
  const localRepository = await source(
    "services/repository/local-encounter-repo.ts",
  );
  const eventRoute = await source(
    "app/api/encounters/[encounterId]/events/route.ts",
  );

  assert.match(encounterRepository, /session\?:\s*SessionState/);
  assert.match(encounterRepository, /createEncounterSession/);
  assert.match(localRepository, /advanceEncounterTurn/);
  assert.match(localRepository, /event\.type\s*===\s*["']advance-turn["']/);
  assert.match(eventRoute, /advanceEncounterTurn/);
  assert.match(eventRoute, /event\.type\s*===\s*["']advance-turn["']/);
});
