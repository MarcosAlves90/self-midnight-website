import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { test } from "vitest";

const srcRoot = new URL("../../../", import.meta.url);

async function source(path: string): Promise<string> {
  return readFile(new URL(path, srcRoot), "utf8");
}

test("character Simultaneous Nullify orchestration delegates to the canonical engine", async () => {
  const integration = await source(
    "modules/encounter-session-state/application/execute-character-nullify-simultaneous.ts",
  );

  assert.match(integration, /getPowerEffectProfile/);
  assert.match(integration, /createCharacterDefenseTarget/);
  assert.match(integration, /executePowerNullifySimultaneous/);
  assert.match(integration, /countModifierApplications/);
  assert.match(integration, /simultaneo/);
  assert.match(integration, /matchesPowerDescriptors/);
  assert.match(integration, /targetEffectIds/);
  assert.match(integration, /availableEffectIds/);
});

test("repository, API, and UI expose identifier-only Simultaneous Nullify mode", async () => {
  const repository = await source("services/repository/encounter-repo.ts");
  const local = await source("services/repository/local-encounter-repo.ts");
  const firebase = await source(
    "services/repository/firebase-encounter-repo.ts",
  );
  const lazy = await source("services/repository/lazy-encounter-repo.ts");
  const route = await source(
    "app/api/encounters/[encounterId]/nullify-simultaneous/route.ts",
  );
  const live = await source(
    "components/pages/encounter/encounter-live-console.tsx",
  );
  const action = await source(
    "components/pages/encounter/encounter-nullify-simultaneous-action.tsx",
  );

  assert.match(repository, /EncounterNullifySimultaneous/);
  assert.match(repository, /executeNullifySimultaneous/);
  assert.match(local, /executeCharacterNullifySimultaneous/);
  assert.match(firebase, /nullify-simultaneous/);
  assert.match(lazy, /executeNullifySimultaneous/);
  assert.match(route, /executeCharacterNullifySimultaneous\(/);
  assert.match(route, /db\.runTransaction/);
  assert.match(route, /targetEffectIds/);
  assert.doesNotMatch(route, /attackBonus\s*:/);
  assert.doesNotMatch(route, /targetEffects\s*:/);
  assert.match(live, /EncounterNullifySimultaneousAction/);
  assert.match(action, /Nulificar Simultâneo/);
  assert.match(action, /<Checkbox\s+[^>]*checked=/s);
  assert.match(action, /targetEffectIds/);
  assert.match(action, /lastSummary\.targets/);
});
