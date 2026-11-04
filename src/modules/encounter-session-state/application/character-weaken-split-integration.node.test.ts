import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "vitest";

const srcRoot = new URL("../../../", import.meta.url);

async function source(path: string): Promise<string> {
  return readFile(new URL(path, srcRoot), "utf8");
}

test("character Weaken Split orchestration delegates rank parcels to canonical resolution", async () => {
  const integration = await source(
    "modules/encounter-session-state/application/execute-character-weaken-split.ts",
  );

  assert.match(integration, /getPowerEffectProfile/);
  assert.match(integration, /createCharacterDefenseTarget/);
  assert.match(integration, /executePowerSplitWithWeakenOutcome/);
  assert.match(integration, /getWeakenResistance/);
  assert.match(integration, /countModifierApplications/);
  assert.match(integration, /splitRank/);
  assert.match(integration, /targetRanks/);
});

test("repository, route and UI expose stable-id Weaken Split without numeric combat authority", async () => {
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

  assert.match(repository, /splits/);
  assert.match(repository, /targetRanks/);
  assert.match(local, /executeCharacterWeakenSplit/);
  assert.match(firebase, /Array\.isArray\(options\.splits\)/);
  assert.match(lazy, /executeWeakenAttack/);
  assert.match(route, /mode: "split"/);
  assert.match(route, /executeCharacterWeakenSplit/);
  assert.match(route, /targetRanks: input\.targetRanks/);
  assert.doesNotMatch(route, /attackBonus\s*:/);
  assert.doesNotMatch(route, /lostPoints\s*:/);
  assert.match(live, /EncounterWeakenAction/);
  assert.match(action, /options\.splits/);
  assert.match(action, /targetRanks/);
  assert.match(action, /Usar Enfraquecer Dividido/);
});
