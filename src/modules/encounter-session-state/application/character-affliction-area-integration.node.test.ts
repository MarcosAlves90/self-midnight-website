import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "vitest";

const srcRoot = new URL("../../../", import.meta.url);

async function source(path: string): Promise<string> {
  return readFile(new URL(path, srcRoot), "utf8");
}

test("Area Perception Affliction is wired through domain, character, repository and route boundaries", async () => {
  const domain = await source(
    "modules/power-uses/domain/execute-power-saving-affliction-area.ts",
  );
  const application = await source(
    "modules/encounter-session-state/application/execute-character-affliction-area.ts",
  );
  const spatial = await source(
    "modules/encounter-session-state/application/spatial-target-eligibility.ts",
  );
  const repository = await source("services/repository/encounter-repo.ts");
  const local = await source("services/repository/local-encounter-repo.ts");
  const firebase = await source(
    "services/repository/firebase-encounter-repo.ts",
  );
  const route = await source(
    "app/api/encounters/[encounterId]/affliction/route.ts",
  );
  const action = await source(
    "components/pages/encounter/encounter-affliction-action.tsx",
  );

  assert.match(domain, /executePowerSavingThrowWithAfflictionArea/);
  assert.match(domain, /consumeEncounterAction/);
  assert.match(application, /executePowerSavingThrowWithAfflictionArea/);
  assert.match(application, /isWithinDistance/);
  assert.match(application, /assessAreaSpatialTarget/);
  assert.match(spatial, /isLineOfEffectBlocked/);
  assert.match(repository, /areaPerceptions/);
  assert.match(local, /executeCharacterAfflictionArea/);
  assert.match(firebase, /executeAfflictionAttack/);
  assert.match(route, /area-perception/);
  assert.match(route, /executeCharacterAfflictionArea/);
  assert.match(action, /targetEvidence/);
  assert.doesNotMatch(route, /attackBonus\s*:/);
  assert.doesNotMatch(route, /resistanceBonus\s*:/);
});
