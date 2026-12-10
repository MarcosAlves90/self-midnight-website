import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "vitest";

const srcRoot = new URL("../../../", import.meta.url);

async function source(path: string): Promise<string> {
  return readFile(new URL(path, srcRoot), "utf8");
}

test("character Affliction orchestration delegates attack, defense, resistance and conditions to canonical engines", async () => {
  const integration = await source(
    "modules/encounter-session-state/application/execute-character-affliction-attack.ts",
  );

  assert.match(integration, /getPowerEffectProfile/);
  assert.match(integration, /createCharacterDefenseTarget/);
  assert.match(integration, /executePowerAttackWithAffliction/);
  assert.match(integration, /countModifierApplications/);
  assert.match(integration, /createAfflictionRecoverySchedule/);
  assert.match(integration, /enqueue-affliction-recovery-schedules/);
  assert.match(integration, /acurado/);
});

test("repository and UI expose stable-id Affliction execution without numeric combat authority", async () => {
  const repository = await source("services/repository/encounter-repo.ts");
  const local = await source("services/repository/local-encounter-repo.ts");
  const firebase = await source(
    "services/repository/firebase-encounter-repo.ts",
  );
  const lazy = await source("services/repository/lazy-encounter-repo.ts");
  const route = await source(
    "app/api/encounters/[encounterId]/affliction/route.ts",
  );
  const eventsRoute = await source(
    "app/api/encounters/[encounterId]/events/route.ts",
  );
  const live = await source(
    "components/pages/encounter/encounter-live-console.tsx",
  );
  const action = await source(
    "components/pages/encounter/encounter-affliction-action.tsx",
  );

  assert.match(repository, /listAfflictionAttackOptions/);
  assert.match(repository, /executeAfflictionAttack/);
  assert.match(local, /executeCharacterAfflictionAttack/);
  assert.match(firebase, /\/affliction/);
  assert.match(lazy, /executeAfflictionAttack/);
  assert.match(route, /powerId/);
  assert.match(route, /effectId/);
  assert.match(route, /targetId/);
  assert.doesNotMatch(route, /attackBonus\s*:/);
  assert.doesNotMatch(route, /resistanceBonus\s*:/);
  assert.match(eventsRoute, /createEncounterRecoveryRoller/);
  assert.match(eventsRoute, /rollAfflictionRecovery/);
  const eventsPost = eventsRoute.slice(eventsRoute.indexOf("export async function POST"));
  const recoverySeed = eventsPost.indexOf("const recoveryRollSeed");
  assert.ok(recoverySeed >= 0 && recoverySeed < eventsPost.indexOf("runTransaction"));
  assert.match(live, /EncounterAfflictionAction/);
  assert.match(action, /Carregando Aflições/);
  assert.match(action, /Nenhuma Aflição compatível/);
});
