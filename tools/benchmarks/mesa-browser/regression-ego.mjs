// Run in the Ego Browser CLI. MESA_REGRESSION=1 is required on the local Vite server.
const { strict: assert } = await import("node:assert");
const { mkdir } = await import("node:fs/promises");
// The caller provides regressionOptions before loading this module.
const { space, port = 19649, evidence, strictClear = true, invert = false } = regressionOptions;
assert(Number.isInteger(port) && port > 1024 && port <= 65535);
assert(Number.isInteger(space));
const task = await taskSpace(space);
const page = task.page("p1");
const peerLabel = regressionOptions.peer ?? (await task.newPage()).label;
const peer = task.page(peerLabel);
const path = "http://127.0.0.1:" + port + "/tools/benchmarks/mesa-browser/regression.html";
const lead = '[data-encounter-participant-id="lead"]';
const preview = "[data-map-drag-preview]";
const ready = (p) => p.waitForFunction(() => window.mesaRegression?.paintedVersion > 0 &&
  document.querySelector("[data-map-art-image], [data-map-art-image-state=error]"), undefined, { timeout: 15000 });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 6500 })
  .catch(error => { throw new Error(p.label + " did not satisfy " + fn.toString(), { cause: error }); });
const frame = (p, selector) => p.evaluate((key) => {
  const element = document.querySelector(key);
  if (!element) throw new Error("Missing geometry: " + key);
  const b = element.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2, cell: b.width };
}, selector);
const widths = [[1440, 900, false], [390, 844, true], [844, 390, true]];
console.log(JSON.stringify({ peer: peerLabel, runner: "Ego", transport: "local in-memory; BroadcastChannel for synthetic peer" }));
if (evidence) await mkdir(evidence, { recursive: true });

async function touch(p, type, point) {
  await p.cdp("Input.dispatchTouchEvent", { type, touchPoints: point ? [{ x: point.x, y: point.y, id: 1 }] : [] });
}
async function press(p, point, mobile) {
  if (mobile) return touch(p, "touchStart", point);
  await p.mouse.move(point.x, point.y, { label: "Point at tabletop target" });
  await p.mouse.down();
}
async function release(p, mobile) {
  if (mobile) return touch(p, "touchEnd");
  await p.mouse.up();
}
async function move(p, point, mobile) {
  if (mobile) return touch(p, "touchMove", point);
  await p.mouse.move(point.x, point.y, { label: "Drag toward adjacent cell" });
}

for (const [w, h, mobile] of widths) {
  const label = w + "x" + h;
  const room = crypto.randomUUID();
  const query = "?room=" + room;
  const errors = (p) => p.evaluate(() => window.mesaRegressionErrors);
  for (const p of [peer, page]) {
    await p.cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
    await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    await p.goto(path + query + (p === peer ? "&role=player" : ""));
    await ready(p);
  }
  assert.deepEqual(await errors(page), []);
  assert.deepEqual(await errors(peer), []);
  const inspection = await page.evaluate((tokenSelector) => {
    const token = document.querySelector(tokenSelector).getBoundingClientRect();
    const x = token.x + token.width / 2;
    const y = token.y + token.height / 2;
    const hit = document.elementFromPoint(x, y);
    const contains = (s) => {
      const r = document.querySelector(s)?.getBoundingClientRect();
      return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    const zones = Object.fromEntries(["play", "tools", "pieces"].map((zone) => {
      const r = document.querySelector('[data-tabletop-zone="' + zone + '"]')?.getBoundingClientRect();
      return [zone, r?.toJSON()];
    }));
    return { hit: hit?.closest(tokenSelector) !== null, overlap: contains('[data-map-art-image]'),
      note: !!document.querySelector("[data-scene-marker-surface]"), zones };
  }, lead);
  assert(inspection.hit && inspection.overlap && inspection.note, "mixed overlap must hit the foreground token");
  for (const [zone, r] of Object.entries(inspection.zones)) {
    assert(r?.width > 0 && r?.height > 0, zone + " must be visible at " + label);
    assert(r.left >= 0 && r.top >= 0 && r.right <= w + 1 && r.bottom <= h + 1, zone + " is out of bounds at " + label);
  }
  if (evidence) await page.screenshot({ path: evidence + "/" + label + "-table.png" });

  const tab = await page.evaluate(() => {
    document.querySelector('[data-art-tool="cursor"]').focus();
    return document.activeElement?.getAttribute("aria-label");
  });
  assert.equal(tab, "Cursor");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Ponteiro");

  const p0 = await frame(page, lead);
  const p1 = { x: p0.x + p0.cell + 2, y: p0.y + 1 };
  const q0 = await frame(peer, lead);
  // A local canvas pan changes camera coordinates without a canonical write.
  const blank = await page.evaluate(() => {
    const viewport = document.querySelector("[data-map-viewport]");
    for (let x = 80; x < innerWidth - 100; x += 24) {
      if ([160, 210].every(y => document.elementFromPoint(x, y)?.matches("[data-map-grid]") &&
        viewport.contains(document.elementFromPoint(x, y)))) return { x, y: 160 };
    }
    throw new Error("No unobscured blank canvas target");
  });
  await press(page, blank, mobile);
  await release(page, mobile);
  const clear = await page.evaluate((key) => document.querySelector(key)?.getAttribute("aria-pressed") === "false", lead);
  await press(page, blank, mobile);
  await move(page, { x: blank.x, y: blank.y + (h < 500 ? -48 : 50) }, mobile);
  await release(page, mobile);
  assert.equal(await page.evaluate(() => window.mesaRegression.writes.length), 0, "selection/pan must not persist");
  const panned = await frame(page, lead);
  assert(Math.abs(panned.y - p0.y) > 15, "pan must visibly move the camera");
  const startHit = await page.evaluate(({ panned, lead }) => !!document.elementFromPoint(panned.x, panned.y)?.closest(lead),
    { panned, lead });
  assert(startHit, "token must remain exposed after pan at " + label);
  const target = { x: p1.x, y: panned.y + 1 };
  await page.evaluate(() => { window.mesaRegression.hold("preview"); window.mesaRegression.hold("write"); });
  await peer.evaluate(() => window.mesaRegression.hold("snapshot"));
  await press(page, panned, mobile);
  await move(page, target, mobile);
  await wait(page, () => window.mesaRegression.pending("preview") > 0);
  await wait(page, s => !!document.querySelector(s), preview);
  assert.equal(Math.round((await frame(peer, lead)).x), Math.round(q0.x), "peer is not moved before preview delivery");
  await page.evaluate(() => window.mesaRegression.release("preview"));
  await wait(peer, () => window.mesaRegression.pending("snapshot") > 0);
  await peer.evaluate(() => window.mesaRegression.release("snapshot"));
  await wait(peer, ({ selector, x }) => {
    const b = document.querySelector(selector)?.getBoundingClientRect();
    return !!b && Math.abs(b.left + b.width / 2 - x) > 15;
  }, { selector: lead, x: q0.x });
  await peer.evaluate(() => window.mesaRegression.hold("snapshot"));
  await release(page, mobile);
  await wait(page, () => window.mesaRegression.pending("write") === 1);
  assert.equal(await page.evaluate(() => window.mesaRegression.canonicalVersion), 1, "write gate holds canonical commit");
  await page.evaluate(() => {
    window.mesaRegression.hold("snapshot");
    window.mesaRegression.release("write");
  });
  await wait(page, () => window.mesaRegression.canonicalVersion === 2 &&
    window.mesaRegression.previews.includes("confirm") && window.mesaRegression.pending("snapshot") >= 2);
  assert.equal(await page.evaluate(() => window.mesaRegression.paintedVersion), 1, "acknowledgment and snapshots must be independent");
  await page.evaluate(() => window.mesaRegression.release("snapshot", true));
  await peer.evaluate(() => window.mesaRegression.release("snapshot", true));
  for (const p of [page, peer]) await wait(p, () => window.mesaRegression.paintedVersion === 2);
  const writes = await page.evaluate(() => window.mesaRegression.writes);
  assert.equal(writes.length, 1, "one canonical write for a successful drop");
  if (invert) assert.equal(writes.length, 2, "intentional failure: one canonical write for a successful drop");
  assert.deepEqual(writes[0], { type: "set-position", version: 1, position: { x: 15, y: 10 } });
  assert(Math.abs((await frame(peer, lead)).x - q0.x - p0.cell) < 3, "peer renders committed target cell");
  await page.evaluate(() => window.mesaRegression.rollDice());
  await wait(page, () => !!document.querySelector("[data-dice-live]"));
  const dice = await page.evaluate(() => document.querySelector("[data-dice-live]").getBoundingClientRect().toJSON());
  assert(dice.left >= 0 && dice.top >= 0 && dice.right <= w + 1 && dice.bottom <= h + 1,
    "dice visible within viewport");
  const diceOverlaps = Object.entries(inspection.zones).filter(([, zone]) =>
    dice.left < zone.right && dice.right > zone.left && dice.top < zone.bottom && dice.bottom > zone.top)
    .map(([zone]) => zone);
  if (evidence) await page.screenshot({ path: evidence + "/" + label + "-dice.png" });
  assert.deepEqual(await errors(page), []);
  console.log(JSON.stringify({ viewport: label, input: mobile ? "CDP touch emulation" : "mouse and keyboard",
    cases: { overlappingHit: true, emptySingleSelectionCleared: clear, pan: true, delayedDrop: true, overlays: true },
    canonicalWrites: writes, reverseSnapshotDelivery: true, diceOverlaps }));
}

// Characterize the known fast-release path independently from the held preview
// above. The intentionally rejected write must not mutate canonical state.
for (const rejected of [false, true]) {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
  await page.goto(path);
  await ready(page);
  await page.evaluate((reject) => {
    window.mesaRegression.failWrite = reject;
    window.framesDuringDrop = [];
    const observe = () => {
      const node = document.querySelector("[data-map-drag-preview]");
      const canonicalToken = document.querySelector('[data-encounter-participant-id="lead"]');
      const value = node ? "preview" : "token";
      const x = Math.round((node ?? canonicalToken).getBoundingClientRect().left);
      const prev = window.framesDuringDrop.at(-1);
      if (!prev || prev.x !== x || prev.value !== value) window.framesDuringDrop.push({ value, x });
      if (window.framesDuringDrop.length < 80 && !window.stopDropFrames) requestAnimationFrame(observe);
    };
    requestAnimationFrame(observe);
  }, rejected);
  const p = await frame(page, lead);
  const x = p.x + p.cell + 1;
  await press(page, p, false);
  await move(page, { x, y: p.y }, false);
  await release(page, false);
  await wait(page, reject => window.mesaRegression.previews.includes(reject ? "cancel" : "confirm"), rejected);
  await wait(page, expected => window.mesaRegression.paintedVersion === expected, rejected ? 1 : 2);
  await wait(page, s => !document.querySelector(s), preview);
  await wait(page, ({ selector, x }) => {
    const b = document.querySelector(selector)?.getBoundingClientRect();
    return !!b && Math.abs(b.left + b.width / 2 - x) < 3;
  }, { selector: lead, x: p.x + (rejected ? 0 : p.cell) });
  const outcome = await page.evaluate(() => {
    window.stopDropFrames = true;
    return { writes: window.mesaRegression.writes.length, frames: window.framesDuringDrop };
  });
  assert.equal(outcome.writes, 1, "rapid drop issues one canonical request");
  console.log(JSON.stringify({ input: "rapid native mouse", viewport: "1440x900",
    outcome: rejected ? "rejected; original cell retained" : "committed; final cell rendered", ...outcome }));
}

for (const mobile of [false, true]) {
  const width = mobile ? 390 : 1440;
  const height = mobile ? 844 : 900;
  await page.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
  await page.goto(path);
  await ready(page);
  await page.waitForSelector('[data-canvas-group="synthetic-group"]');
  const points = await page.evaluate(() => {
    const read = (selector) => {
      const r = document.querySelector(selector).getBoundingClientRect();
      for (let y = r.top + 2; y < r.bottom; y += 4) {
        for (let x = r.left + 2; x < r.right; x += 4)
          if (document.elementFromPoint(x, y)?.closest(selector)) return { x, y };
      }
      throw new Error("No hit target for " + selector);
    };
    return {
      token: read('[data-encounter-participant-id="lead"]'),
      image: read('[data-art-select-key="image:parchment"]'),
    };
  });
  if (mobile) {
    const toggle = await page.evaluate(() => {
      const r = [...document.querySelectorAll("button")].find(b => b.textContent === "Selecionar várias").getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await press(page, toggle, true);
    await release(page, true);
  } else await page.keyboard.down("Shift");
  try {
    for (const p of [points.token, points.image]) {
      await press(page, p, mobile);
      await release(page, mobile);
    }
  } finally { if (!mobile) await page.keyboard.up("Shift"); }
  await wait(page, () => document.querySelectorAll("[data-group-member-selected]").length === 2);
  const groupActionVisible = () => page.evaluate(() =>
    [...document.querySelectorAll("button")].some(b => b.textContent === "Agrupar" && !b.disabled));
  assert(await groupActionVisible(), "Group must be available when two pieces are selected");
  // The count and Group button can reflow the mobile controls after selection.
  const blank = await page.evaluate(() => {
    for (const y of [232, 252, 282, 330]) {
      for (let x = 100; x < innerWidth - 80; x += 20) {
        if ([[x, y], [x + 22, y + 24], [x + 58, y + 24]].every(([a, b]) =>
          document.elementFromPoint(a, b)?.matches("[data-map-grid]"))) return { x, y };
      }
    }
    throw new Error("No unobscured background target after group controls opened");
  });
  if (evidence) await page.screenshot({ path: evidence + "/" + width + "x" + height + "-selected.png" });
  if (mobile) {
    const twoTouches = (distance) => [{ ...blank, id: 1 }, { x: blank.x + distance, y: blank.y + 24, id: 2 }];
    await page.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: twoTouches(22) });
    await page.cdp("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: twoTouches(58) });
    await page.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    assert.equal(await page.evaluate(() => document.querySelectorAll("[data-group-member-selected]").length), 2,
      "two-finger gesture must not clear the active choice");
  }
  await press(page, blank, mobile);
  await release(page, mobile);
  if (strictClear) await wait(page, () => !document.querySelector("[data-group-member-selected]"));
  const remaining = await page.evaluate(() => document.querySelectorAll("[data-group-member-selected]").length);
  if (strictClear) {
    assert.equal(remaining, 0, "background must clear all selected pieces");
    assert(!(await groupActionVisible()), "Group must not remain actionable after clearing");
  }
  if (evidence) await page.screenshot({ path: evidence + "/" + width + "x" + height + "-cleared.png" });
  assert.equal(await page.evaluate(() => window.mesaRegression.writes.length), 0);
  console.log(JSON.stringify({ input: mobile ? "CDP touch multi-select" : "Shift + mouse", viewport: width + "x" + height,
    baseline: { selectedBeforeOutsideClick: 2, selectedAfterOutsideClick: remaining }, persistence: "no writes" }));
}
