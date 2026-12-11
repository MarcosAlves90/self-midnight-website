/**
 * Measures a synthetic stream of already-authorized Mesas document snapshots.
 * Run on Node 22+:
 * node --experimental-strip-types tools/benchmarks/mesa-discovery.mjs <baseline.ts> <candidate.ts>
 * Labels follow argument order. This does not measure network or UI latency.
 */
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

const paths = process.argv.slice(2);
assert.equal(paths.length, 2, "Pass baseline and candidate watcher source paths");
const watchers = await Promise.all(paths.map(async (path) =>
  (await import(pathToFileURL(resolve(path)).href)).watchDiscoveredTables,
));

const updates = 4000;
const samples = 7;

async function sample(watchDiscoveredTables, size, mode) {
  const ids = Array.from({ length: size }, (_, i) => String(i));
  const documents = ids.map((id) => ({ id, revision: 0 }));
  const callbacks = new Map();
  let publications = 0;
  let latest = [];
  const stop = watchDiscoveredTables({
    discover: async () => ids,
    watch(id, change) {
      callbacks.set(id, change);
      return () => callbacks.delete(id);
    },
    update(next) {
      publications++;
      latest = next;
    },
  });
  try {
    await Promise.resolve();
    const emitters = ids.map((id) => callbacks.get(id));
    emitters.forEach((emit, i) => emit(documents[i]));
    assert.equal(publications, 1);
    assert.deepEqual(latest, documents);

    const start = performance.now();
    for (let i = 0; i < updates; i++) {
      const index = i % size;
      if (mode === "changed") documents[index] = { id: ids[index], revision: i + 1 };
      emitters[index](documents[index]);
    }
    const duration = performance.now() - start;
    assert.equal(publications, mode === "changed" ? updates + 1 : 1);
    assert.deepEqual(latest, documents);
    return duration;
  } finally {
    stop();
  }
}

function median(values) {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

for (const size of [8, 32, 128, 512]) {
  for (const mode of ["unchanged", "changed"]) {
    const durations = [[], []];
    for (const watcher of watchers) await sample(watcher, size, mode);
    for (let round = 0; round < samples; round++) {
      for (const index of round % 2 === 0 ? [0, 1] : [1, 0]) {
        durations[index].push(await sample(watchers[index], size, mode));
      }
    }
    console.log(JSON.stringify({
      size, mode, updates, samples,
      baselineMedianMs: Number(median(durations[0]).toFixed(2)),
      candidateMedianMs: Number(median(durations[1]).toFixed(2)),
    }));
  }
}
