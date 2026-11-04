import { readFile } from "node:fs/promises";
import { test } from "vitest";
import assert from "node:assert/strict";

const srcRoot = new URL("../../../", import.meta.url);

async function source(path: string): Promise<string> {
  return readFile(new URL(path, srcRoot), "utf8");
}

test("character Multiattack Damage orchestration delegates to canonical engines", async () => {
  const integration = await source(
    "modules/encounter-session-state/application/execute-character-damage-multiattack.ts",
  );

  assert.match(integration, /getPowerEffectProfile/);
  assert.match(integration, /createCharacterDefenseTarget/);
  assert.match(integration, /executePowerMultiattackWithDamageResistance/);
  assert.match(integration, /countModifierApplications/);
  assert.match(integration, /multiataque/);
  assert.match(integration, /targetIds/);
});

test("repository and UI expose explicit stable-id Multiattack Damage mode", async () => {
  const repository = await source("services/repository/encounter-repo.ts");
  const local = await source("services/repository/local-encounter-repo.ts");
  const firebase = await source(
    "services/repository/firebase-encounter-repo.ts",
  );
  const lazy = await source("services/repository/lazy-encounter-repo.ts");
  const route = await source(
    "app/api/encounters/[encounterId]/damage/route.ts",
  );
  const live = await source(
    "components/pages/encounter/encounter-live-console.tsx",
  );
  const action = await source(
    "components/pages/encounter/encounter-damage-action.tsx",
  );

  assert.match(repository, /multiattacks/);
  assert.match(repository, /targetIds/);
  assert.match(local, /executeCharacterDamageMultiattack/);
  assert.match(firebase, /\/damage/);
  assert.match(lazy, /executeDamageAttack/);
  assert.match(route, /mode/);
  assert.match(route, /targetIds/);
  assert.doesNotMatch(route, /attackBonus\s*:/);
  assert.doesNotMatch(route, /toughness\s*:/i);
  assert.match(live, /EncounterDamageAction/);
  assert.match(action, /multiattack/);
  assert.match(action, /targetIds/);
});
