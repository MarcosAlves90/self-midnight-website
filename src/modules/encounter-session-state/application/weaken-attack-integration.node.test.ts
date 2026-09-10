import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "vitest";

const srcRoot = new URL("../../../", import.meta.url);

async function source(path: string): Promise<string> {
  return readFile(new URL(path, srcRoot), "utf8");
}

test("character Weaken orchestration delegates to canonical attack and resistance engines", async () => {
  const integration = await source(
    "modules/encounter-session-state/application/execute-character-weaken-attack.ts",
  );

  assert.match(integration, /getPowerEffectProfile/);
  assert.match(integration, /createCharacterDefenseTarget/);
  assert.match(integration, /executePowerAttackWithWeakenOutcome/);
  assert.match(integration, /getWeakenResistance/);
  assert.match(integration, /countModifierApplications/);
  assert.match(integration, /acurado/);
});

test("repository, route and UI expose stable-id Weaken execution without numeric combat authority", async () => {
  const repository = await source("services/repository/encounter-repo.ts");
  const local = await source("services/repository/local-encounter-repo.ts");
  const firebase = await source(
    "services/repository/firebase-encounter-repo.ts",
  );
  const lazy = await source("services/repository/lazy-encounter-repo.ts");
  const route = await source(
    "app/api/encounters/[encounterId]/weaken/route.ts",
  );
  const live = await source(
    "components/pages/encounter/encounter-live-console.tsx",
  );
  const action = await source(
    "components/pages/encounter/encounter-weaken-action.tsx",
  );

  assert.match(repository, /listWeakenAttackOptions/);
  assert.match(repository, /executeWeakenAttack/);
  assert.match(local, /executeCharacterWeakenAttack/);
  assert.match(firebase, /\/weaken/);
  assert.match(lazy, /executeWeakenAttack/);
  assert.match(route, /powerId/);
  assert.match(route, /effectId/);
  assert.match(route, /targetId/);
  assert.doesNotMatch(route, /attackBonus\s*:/);
  assert.doesNotMatch(route, /toughness\s*:/i);
  assert.match(live, /EncounterWeakenAction/);
  assert.match(action, /Carregando ataques de Enfraquecer/);
  assert.match(action, /Nenhum ataque de Enfraquecer compatível/);
});
