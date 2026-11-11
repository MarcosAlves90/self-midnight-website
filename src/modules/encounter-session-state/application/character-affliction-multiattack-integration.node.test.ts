import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "vitest";

const srcRoot = new URL("../../../", import.meta.url);

async function source(path: string): Promise<string> {
  return readFile(new URL(path, srcRoot), "utf8");
}

test("character Multiattack Affliction delegates ordered checks and outcomes to the canonical engines", async () => {
  const integration = await source(
    "modules/encounter-session-state/application/execute-character-affliction-multiattack.ts",
  );

  assert.match(integration, /createCharacterDefenseTarget/);
  assert.match(integration, /executePowerMultiattackWithAfflictionOutcome/);
  assert.match(integration, /targetIds/);
  assert.match(integration, /resistanceModifiers/);
  assert.match(integration, /automatic-failure/);
  assert.match(integration, /createAfflictionRecoverySchedule/);
  assert.match(integration, /enqueue-affliction-recovery-schedules/);
  assert.match(integration, /remove-affliction-recovery-schedules/);
  assert.doesNotMatch(integration, /Math\.random/);
});

test("repository, route, and UI expose only explicit multi-target selection", async () => {
  const repository = await source("services/repository/encounter-repo.ts");
  const local = await source("services/repository/local-encounter-repo.ts");
  const firebase = await source(
    "services/repository/firebase-encounter-repo.ts",
  );
  const lazy = await source("services/repository/lazy-encounter-repo.ts");
  const route = await source(
    "app/api/encounters/[encounterId]/affliction/route.ts",
  );
  const page = await source("components/pages/encounter/encounter-page.tsx");
  const live = await source(
    "components/pages/encounter/encounter-live-console.tsx",
  );
  const action = await source(
    "components/pages/encounter/encounter-affliction-action.tsx",
  );

  assert.match(repository, /ExecuteEncounterAfflictionMultiattackInput/);
  assert.match(repository, /multiattacks/);
  assert.match(local, /executeCharacterAfflictionMultiattack/);
  assert.match(firebase, /multiattacks/);
  assert.match(lazy, /ExecuteEncounterAfflictionInput/);
  assert.match(route, /input\.mode === "multiattack"/);
  assert.match(route, /targetIds/);
  assert.match(route, /Object\.fromEntries/);
  assert.doesNotMatch(route, /attackBonus\s*:/);
  assert.doesNotMatch(route, /resistanceBonus\s*:/);
  assert.match(page, /ExecuteEncounterAfflictionInput/);
  assert.match(live, /ExecuteEncounterAfflictionInput/);
  assert.match(action, /multiple/);
  assert.match(action, /selectedTargetIds/);
});
