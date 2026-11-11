import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";

import { getDefenseClass } from "./defense-class";

test("defense class adds the system base 10 to projected defense rank", () => {
  assert.equal(getDefenseClass(6), 16);
  assert.equal(getDefenseClass(0), 10);
  assert.equal(getDefenseClass(-2), 8);
  assert.throws(() => getDefenseClass(Number.NaN), /finite/i);
  assert.throws(() => getDefenseClass(Number.POSITIVE_INFINITY), /finite/i);
});

test("character defense targets convert projected rank through the canonical helper", () => {
  const source = readFileSync(
    new URL("./create-character-defense-target.ts", import.meta.url),
    "utf8",
  );

  assert.match(
    source,
    /getDefenseClass\(projection\[request\.defense\]\.total\)/,
  );
});
