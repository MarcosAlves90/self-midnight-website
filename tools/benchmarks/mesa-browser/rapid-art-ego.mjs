// Run with the opt-in Vite regression fixture and two disposable Ego pages.
const { strict: assert } = await import("node:assert");
const { mkdir } = await import("node:fs/promises");
const { space, peer: peerLabel, port = 19633, evidence } = rapidOptions;
assert(Number.isInteger(space) && Number.isInteger(port) && port > 1024 && port < 65536);
const task = await taskSpace(space);
const actor = task.page("p1");
const observer = peerLabel ? task.page(peerLabel) : await task.newPage();
const root = "http://127.0.0.1:" + port + "/tools/benchmarks/mesa-browser/regression.html";
const wait = (p, predicate, arg) => p.waitForFunction(predicate, arg, { timeout: 4500 });
const xOf = (p, selector) => p.evaluate((sel) => Number.parseFloat(document.querySelector(sel).style.left), selector);
if (evidence) await mkdir(evidence, { recursive: true });

const scenarios = [
  { kind: "image", id: "parchment", paint: "[data-map-art-image]" },
  { kind: "stroke", id: "ink", paint: "svg[data-map-art-marks]" },
  { kind: "text", id: "caption", paint: '[data-map-text-label="caption"]' },
];

for (const { kind, id, paint } of scenarios) {
  const room = crypto.randomUUID();
  const query = "?artReload=1&room=" + room;
  const key = "[data-art-select-key='" + kind + ":" + id + "']";
  const handle = "[data-map-art-id='" + id + "'] button[aria-label^='Selecionar e mover']";
  for (const p of [observer, actor]) {
    await p.cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.goto(root + query + (p === observer ? "&role=player" : ""));
    await p.waitForSelector("[data-map-art-image]");
    await p.waitForSelector(paint);
  }

  const hit = await actor.evaluate((sel) => {
    const bounds = document.querySelector(sel).getBoundingClientRect();
    const cx = bounds.x + bounds.width / 2, cy = bounds.y + bounds.height / 2;
    let best;
    for (let y = bounds.top - 1; y <= bounds.bottom + 1; y += 2) {
      for (let x = bounds.left; x <= bounds.right; x += 2) {
        if (!document.elementFromPoint(x, y)?.closest(sel)) continue;
        const distance = Math.hypot(x - cx, y - cy);
        if (!best || distance < best.distance) best = { x, y, distance };
      }
    }
    if (!best) throw new Error("Artwork is not selectable");
    return best;
  }, key);
  await actor.mouse.click(hit.x, hit.y, { label: "Select visible tabletop artwork" });
  await wait(actor, (sel) => {
    const box = document.querySelector(sel)?.getBoundingClientRect();
    return !!box && box.width > 35 && !!document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest(sel);
  }, handle);
  const p = await actor.evaluate((sel) => {
    const box = document.querySelector(sel).getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }, handle);
  const actorOrigin = await xOf(actor, paint);
  const peerOrigin = await xOf(observer, paint);
  await observer.evaluate(() => window.mesaRegression.hold("snapshot"));

  await actor.evaluate((selector) => {
    const state = window.mesaRegression;
    state.hold("preview"); state.hold("write"); state.hold("snapshot");
    window.rapidTrace = { positions: [], presses: [] };
    for (const type of ["pointerdown", "pointermove", "pointerup"]) {
      document.addEventListener(type, (event) => {
        if (window.rapidTrace.presses.length >= 12 || !event.target.closest("[data-map-art-object]")) return;
        window.rapidTrace.presses.push([type, event.timeStamp, event.clientX]);
      }, true);
    }
    const frame = () => {
      const trace = window.rapidTrace;
      const coordinate = Number.parseFloat(document.querySelector(selector)?.style.left);
      if (Number.isFinite(coordinate) && trace.positions.at(-1) !== coordinate) trace.positions.push(coordinate);
      if (!trace.stopped) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }, paint);

  await actor.mouse.move(p.x, p.y, { label: "Point at artwork handle" });
  await actor.mouse.down();
  await actor.mouse.move(p.x + 113, p.y + 24, { label: "Drag artwork across board" });
  await actor.mouse.up();
  await wait(actor, () => window.mesaRegression.pending("preview") === 1 &&
    window.mesaRegression.previews.join(",") === "move");
  const elapsed = await actor.evaluate(() => {
    const events = window.rapidTrace.presses;
    return events.find(e => e[0] === "pointerup")[1] - events.find(e => e[0] === "pointerdown")[1];
  });
  assert(elapsed < 160, kind + " release must precede the next preview interval");
  await wait(actor, origin => window.rapidTrace.positions.some(x => x > origin + 90), actorOrigin);

  // The original regression: a second local action invalidated the valid
  // pending drop even though neither the object revision nor access changed.
  await actor.mouse.click(110, 565, { label: "Deselect artwork without writing" });
  await wait(actor, (sel) => document.querySelector(sel).classList.contains("sr-only"), handle);
  assert((await xOf(actor, paint)) > actorOrigin + 90, "deselection must not reset the dropped artwork");
  assert.equal(await xOf(observer, paint), peerOrigin);
  assert.equal(await actor.evaluate(() => window.mesaRegression.artWrites.length), 0);
  await actor.evaluate(() => window.mesaRegression.release("preview"));
  await wait(actor, () => window.mesaRegression.pending("write") === 1);
  await wait(observer, () => window.mesaRegression.pending("snapshot") >= 2);
  await observer.evaluate(() => window.mesaRegression.release("snapshot", true));
  await wait(observer, ({ paint, origin }) => Number.parseFloat(document.querySelector(paint).style.left) > origin + 90,
    { paint, origin: peerOrigin });
  assert.equal(await actor.evaluate(({ kind, id }) => window.mesaRegression.artAnchor(kind, id).revision, { kind, id }), 0);
  if (evidence) await actor.screenshot({ path: evidence + "/" + kind + "-deselected-pending.png" });
  await observer.evaluate(() => window.mesaRegression.hold("snapshot"));
  await actor.evaluate(() => window.mesaRegression.release("write"));
  await wait(actor, ({ kind, id }) => window.mesaRegression.artAnchor(kind, id).revision === 1 &&
    window.mesaRegression.previews.includes("confirm"), { kind, id });
  await wait(observer, () => window.mesaRegression.pending("snapshot") >= 2);
  await actor.evaluate(() => window.mesaRegression.release("snapshot", true));
  await observer.evaluate(() => window.mesaRegression.release("snapshot", true));
  const local = await xOf(actor, paint);
  const remote = await xOf(observer, paint);
  const final = await actor.evaluate(() => {
    window.rapidTrace.stopped = true;
    return { positions: window.rapidTrace.positions, writes: window.mesaRegression.artWrites };
  });
  assert.equal(final.writes.length, 1);
  assert.equal(final.writes[0].target, kind + ":" + id);
  assert(Math.abs(local - actorOrigin - 113) < 1);
  assert(Math.abs(remote - peerOrigin - 113) < 1);
  const moved = final.positions.findIndex(x => x > actorOrigin + 90);
  assert(moved >= 0 && final.positions.slice(moved).every(x => x > actorOrigin + 90), "no origin frame after movement appeared");

  await observer.reload();
  await observer.waitForSelector(paint);
  await wait(observer, ({ paint, origin }) => Math.abs(Number.parseFloat(document.querySelector(paint).style.left) - origin - 113) < 1,
    { paint, origin: peerOrigin });
  await actor.evaluate((room) => {
    for (const key of ["image", "drawing", "text"]) localStorage.removeItem("mesa-regression-art:" + room + ":" + key);
  }, room);
  console.log(JSON.stringify({ kind, elapsedMs: elapsed, transport: "synthetic local, two contexts", input: "native mouse, Ego 1440x900",
    localDelta: local - actorOrigin, peerDelta: remote - peerOrigin, writes: final.writes, paintedPositions: final.positions,
    reload: "observer read committed placement from isolated fixture storage" }));
}
