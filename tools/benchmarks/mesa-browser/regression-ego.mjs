// Run in the Ego Browser CLI. MESA_REGRESSION=1 is required on the local Vite server.
const { strict: assert } = await import("node:assert");
const { mkdir } = await import("node:fs/promises");
// The caller provides regressionOptions before loading this module.
const { space, port = 19649, evidence, strictClear = true, invert = false, groupingOnly = false } = regressionOptions;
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

if (!groupingOnly) for (const [w, h, mobile] of widths) {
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
  await page.cdp("Page.bringToFront", {});
  await wait(page, () => document.visibilityState === "visible");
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
if (!groupingOnly) for (const rejected of [false, true]) {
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

for (const [width, height, mobile] of widths) {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
  await page.goto(path);
  await page.cdp("Page.bringToFront", {});
  await wait(page, () => document.visibilityState === "visible");
  await ready(page);
  await page.waitForSelector('[data-canvas-group="synthetic-group"]');
  const pointFor = (selector) => page.evaluate((selector) => {
    const r = document.querySelector(selector).getBoundingClientRect();
    const hits = (x, y) => document.elementFromPoint(x, y)?.closest(selector);
    const center = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    // Chrome can retarget a touch near a neighboring control. Find an
    // exposed interior rather than using the first point on the edge.
    for (const radius of [12, 5]) {
      let best;
      for (let y = Math.max(radius, r.top + radius); y < Math.min(innerHeight, r.bottom); y += 5) {
        for (let x = Math.max(radius, r.left + radius); x < Math.min(innerWidth, r.right); x += 5) {
          const distance = Math.hypot(x - center.x, y - center.y);
          if ((!best || distance < best.distance) && [[x, y], [x-radius, y], [x+radius, y], [x, y-radius], [x, y+radius]]
            .every(([a, b]) => hits(a, b))) best = { x, y, distance };
        }
      }
      if (best) return { x: best.x, y: best.y };
    }
    throw new Error("No exposed interior hit target for " + selector);
  }, selector);
  const toggle = 'role:button[name="Selecionar várias"]';
  assert.equal(await page.evaluate(() => [...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Selecionar várias")), mobile);
  if (mobile) {
    // Activate the touch affordance with a keyboard, as on a phone with a
    // hardware keyboard. Physical touch continues to select map objects.
    await page.focus(toggle);
    await page.keyboard.press("Enter");
    await wait(page, () => [...document.querySelectorAll("button")].some(b =>
      b.textContent.trim() === "Selecionar várias" && b.getAttribute("aria-pressed") === "true"));
  }
  async function chooseTwo() {
    if (!mobile) await page.keyboard.down("Shift");
    try {
      for (const selector of [lead, '[data-art-select-key="image:parchment"]']) {
        const p = await pointFor(selector);
        await press(page, p, mobile);
        await release(page, mobile);
      }
    } finally { if (!mobile) await page.keyboard.up("Shift"); }
    await wait(page, () => document.querySelectorAll("[data-group-member-selected]").length === 2);
  }
  await chooseTwo();
  const groupActionVisible = () => page.evaluate(() =>
    [...document.querySelectorAll("button")].some(b => b.textContent === "Agrupar" && !b.disabled));
  assert(await groupActionVisible(), "Group must be available when two pieces are selected");
  if (!groupingOnly) {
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
    console.log(JSON.stringify({ input: mobile ? "CDP touch and keyboard toggle" : "Shift + mouse", viewport: width + "x" + height,
      baseline: { selectedBeforeOutsideClick: 2, selectedAfterOutsideClick: remaining }, persistence: "no writes" }));

    if (remaining !== 0) continue; // Historical characterization before the selection fix.
    if (mobile) {
      await page.focus(toggle);
      await page.keyboard.press("Enter");
      await wait(page, () => [...document.querySelectorAll("button")].some(b =>
        b.textContent.trim() === "Selecionar várias" && b.getAttribute("aria-pressed") === "false"));
      await page.keyboard.press("Enter");
    }
    await chooseTwo();
  }
  const geometry = await page.evaluate(() => {
    const panel = document.querySelector('[data-tabletop-group-controls]');
    const bounds = panel.getBoundingClientRect();
    const areas = [...document.querySelectorAll('[data-tabletop-zone="tools"], [data-tabletop-zone="play"], [data-tabletop-zone="pieces"]')];
    return { inside: bounds.left >= 0 && bounds.top >= 0 && bounds.right <= innerWidth && bounds.bottom <= innerHeight,
      overlaps: areas.flatMap(e => {
        const b = e.getBoundingClientRect();
        return bounds.left < b.right && bounds.right > b.left && bounds.top < b.bottom && bounds.bottom > b.top ? [e.dataset.tabletopZone] : [];
      }) };
  });
  assert(geometry.inside);
  assert.deepEqual(geometry.overlaps, [], "group actions should not overlap other tabletop docks");
  await hitAction(page, "Agrupar", mobile);
  await wait(page, () => window.mesaRegression.groupWrites.join(",") === "group" &&
    !!document.querySelector('[data-canvas-group="fixture-group-2"]'));
  await hitAction(page, "Desagrupar", mobile);
  await wait(page, () => window.mesaRegression.groupWrites.join(",") === "group,ungroup" &&
    !document.querySelector('[data-canvas-group="fixture-group-2"]'));
  assert.equal(await page.evaluate(() => window.mesaRegression.writes.length), 0);
  if (mobile) {
    await page.focus(toggle);
    await page.keyboard.press("Enter");
    await wait(page, () => [...document.querySelectorAll("button")].some(b =>
      b.textContent.trim() === "Selecionar várias" && b.getAttribute("aria-pressed") === "true"));
    await page.keyboard.press("Enter");
    await wait(page, () => [...document.querySelectorAll("button")].some(b =>
      b.textContent.trim() === "Selecionar várias" && b.getAttribute("aria-pressed") === "false"));
  }
  if (evidence) await page.screenshot({ path: evidence + "/" + width + "x" + height + "-exited.png" });
  console.log(JSON.stringify({ viewport: width + "x" + height, grouping: ["group", "ungroup"],
    renderedToolbar: geometry, input: mobile ? "touch emulation with hardware-key events" : "Shift + mouse" }));
  // Keep multi-contact testing at the end of this viewport. Reset the
  // document before the next case to avoid CDP contact-history carryover.
  if (mobile && !groupingOnly) {
    await hitAction(page, "Selecionar várias", true);
    await chooseTwo();
    const pinchPoint = await page.evaluate(() => {
      for (const y of [210, 232, 252, 282, 330]) {
        for (let x = 105; x < innerWidth - 95; x += 20) {
          if ([[x, y], [x + 22, y + 24], [x + 58, y + 24]].every(([a, b]) =>
            document.elementFromPoint(a, b)?.matches("[data-map-grid]"))) return { x, y };
        }
      }
      throw new Error("No unobscured point for multi-touch");
    });
    const twoTouches = (distance) => [{ ...pinchPoint, id: 1 }, { x: pinchPoint.x + distance, y: pinchPoint.y + 24, id: 2 }];
    await page.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: twoTouches(22) });
    await page.cdp("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: twoTouches(58) });
    await page.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    assert.equal(await page.evaluate(() => document.querySelectorAll("[data-group-member-selected]").length), 2,
      "two-finger gesture must not clear the active choice");
  }
}

async function hitAction(p, name, mobile) {
  await wait(p, label => [...document.querySelectorAll("button")].some(b => b.textContent.trim() === label && !b.disabled), name);
  const at = await p.evaluate((label) => {
    const button = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === label);
    if (!button || button.disabled) throw new Error("Missing enabled action: " + label);
    const r = button.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (!button.contains(document.elementFromPoint(x, y))) throw new Error("Covered action: " + label);
    return { x, y };
  }, name);
  await press(p, at, mobile);
  await release(p, mobile);
}

const isToggle = (pressed) => [...document.querySelectorAll("button")].some(b =>
  b.textContent.trim() === "Selecionar várias" && (pressed == null || b.getAttribute("aria-pressed") === pressed));
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1100, height: 760, deviceScaleFactor: 1, mobile: true });
await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
await page.goto(path);
await ready(page);
await wait(page, isToggle, null);
await hitAction(page, "Selecionar várias", true);
await wait(page, isToggle, "true");
const hybridEmpty = await page.evaluate(() => {
  for (let x = 185; x < innerWidth - 100; x += 24)
    if (document.elementFromPoint(x, 225)?.matches("[data-map-grid]")) return { x, y: 225 };
  throw new Error("No hybrid empty hit");
});
await press(page, hybridEmpty, false);
await release(page, false);
await wait(page, () => ![...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Selecionar várias"));
await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
await wait(page, () => matchMedia("(any-pointer: coarse)").matches || matchMedia("(pointer: coarse)").matches);
await press(page, hybridEmpty, true);
await release(page, true);
await wait(page, isToggle, "false");
await hitAction(page, "Selecionar várias", true);
await wait(page, isToggle, "true");
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
await wait(page, isToggle, "true");
await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await wait(page, () => ![...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Selecionar várias"));
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
await wait(page, isToggle, "false");
console.log(JSON.stringify({ input: "hybrid CDP touch then native mouse, with viewport and capability changes",
  touchToggle: ["armed on touch", "hidden for mouse", "reachable and disarmed on touch return", "keeps mode across rotation", "resets on touch capability loss"] }));

if (evidence) {
  // Capture the appearance in a separate exercise so screenshots cannot
  // interfere with the input-switch and rotation assertions above.
  await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1100, height: 760, deviceScaleFactor: 1, mobile: true });
  await page.goto(path);
  await ready(page);
  await wait(page, isToggle, "false");
  await hitAction(page, "Selecionar várias", true);
  await wait(page, isToggle, "true");
  await page.screenshot({ path: evidence + "/1100x760-hybrid-touch.png" });
  await press(page, hybridEmpty, false);
  await release(page, false);
  await wait(page, () => ![...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Selecionar várias"));
  await page.screenshot({ path: evidence + "/1100x760-hybrid-mouse.png" });
}
