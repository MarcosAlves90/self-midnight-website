import { spawnSync } from "node:child_process";

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error("Firebase Emulator did not set FIRESTORE_EMULATOR_HOST.");
  process.exit(1);
}

const result = spawnSync(
  "vitest",
  [
    "run",
    "firebase/firestore.rules.test.ts",
    "firebase/narrative-items.integration.test.ts",
    "firebase/tabletop-gm-active-sheet.integration.test.ts",
    "firebase/map-art-position-lock.integration.test.ts",
    "firebase/tabletop-position-lock.integration.test.ts",
    "firebase/tabletop-groups.integration.test.ts",
  ],
  {
    env: { ...process.env, REQUIRE_FIRESTORE_RULES: "1" },
    shell: process.platform === "win32",
    stdio: "inherit",
  },
);

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

process.exit(result.status ?? 1);
