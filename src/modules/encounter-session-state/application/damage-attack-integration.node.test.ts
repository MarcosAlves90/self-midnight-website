import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "vitest";

const srcRoot = new URL("../../../", import.meta.url);

async function source(path: string): Promise<string> {
  return readFile(new URL(path, srcRoot), "utf8");
}

test("character Damage orchestration delegates to canonical power and defense engines", async () => {
  const integration = await source(
    "modules/encounter-session-state/application/execute-character-damage-attack.ts",
  );

  assert.match(integration, /getPowerEffectProfile/);
  assert.match(integration, /createCharacterDefenseTarget/);
  assert.match(integration, /executePowerAttackWithDamageResistance/);
  assert.match(integration, /countModifierApplications/);
  assert.match(integration, /acurado/);
});

test("repository and UI expose stable-id Damage execution without numeric combat authority", async () => {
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

  assert.match(repository, /listDamageAttackOptions/);
  assert.match(repository, /executeDamageAttack/);
  assert.match(local, /executeCharacterDamageAttack/);
  assert.match(firebase, /\/damage/);
  assert.match(lazy, /executeDamageAttack/);
  assert.match(route, /powerId/);
  assert.match(route, /effectId/);
  assert.match(route, /targetId/);
  assert.doesNotMatch(route, /attackBonus\s*:/);
  assert.doesNotMatch(route, /toughness\s*:/i);
  assert.match(live, /EncounterDamageAction/);
  assert.match(action, /Carregando ataques/);
  assert.match(action, /Nenhum ataque de Dano compatível/);
});
