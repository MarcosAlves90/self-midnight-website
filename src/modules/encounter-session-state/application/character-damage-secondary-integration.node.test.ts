import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { test } from "vitest";

const srcRoot = new URL("../../../", import.meta.url);

async function source(path: string): Promise<string> {
  return readFile(new URL(path, srcRoot), "utf8");
}

test("character Secondary Damage orchestration delegates to canonical engines", async () => {
  const integration = await source(
    "modules/encounter-session-state/application/execute-character-damage-secondary.ts",
  );

  assert.match(integration, /getPowerEffectProfile/);
  assert.match(integration, /createCharacterDefenseTarget/);
  assert.match(integration, /executePowerAttackWithDamageResistance/);
  assert.match(integration, /enqueue-secondary-effect-schedules/);
  assert.match(integration, /countModifierApplications/);
  assert.match(integration, /efeito-secundario/);
});

test("repository, API, and UI expose stable-id Secondary Damage mode", async () => {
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

  assert.match(repository, /secondaries/);
  assert.match(repository, /mode: "secondary"/);
  assert.match(local, /executeCharacterDamageSecondary/);
  assert.match(firebase, /secondaries/);
  assert.match(lazy, /executeDamageAttack/);
  assert.match(route, /mode: "secondary"/);
  assert.match(route, /listCharacterDamageSecondaryOptions/);
  assert.doesNotMatch(route, /attackBonus\s*:/);
  assert.doesNotMatch(route, /toughness\s*:/i);
  assert.match(live, /EncounterDamageAction/);
  assert.match(action, /Dano com Efeito Secundário/);
  assert.match(action, /secondaryEffect/);
});
