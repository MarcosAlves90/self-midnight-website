// Synthetic local browser regression; run with the Ego account's disposable space.
const { strict: assert } = await import("node:assert");
const { mkdir } = await import("node:fs/promises");
const { space, actor, peer, port, evidence, baseline = false } = textHandoffOptions;
const task = await taskSpace(space);
const page = task.page(actor), other = task.page(peer);
const tabs = await task.tabs();
for (const label of [actor, peer]) assert.equal(tabs.find((tab) => tab.label === label)?.openedBy, "agent");
if (evidence) await mkdir(evidence, { recursive: true });
const save = async (name) => evidence && page.screenshot({ path: evidence + "/" + name + ".png" });
const wait = (fn, args) => page.waitForFunction(fn, args, { timeout: 18_000 });
const pending = "[data-map-pending-text]";
const field = "[data-map-text-editor] textarea";
const label = (id) => '[data-map-text-label="' + id + '"]';
const url = "http://127.0.0.1:" + port +
  "/tools/benchmarks/mesa-browser/regression.html?artReload=1&layerList=1&room=" + crypto.randomUUID();
for (const [tab, role] of [[other, "&role=player"], [page, ""]]) {
  await tab.cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, mobile: false, deviceScaleFactor: 1 });
  await tab.goto(url + role, { timeout: 45000 });
  await tab.waitForSelector(label("caption"));
}
await page.cdp("Page.bringToFront", {});
async function begin(text) {
  await page.click('button[aria-label="Texto"]');
  const placement = { x: 1040, y: text.includes("snapshot") ? 560 : 360 };
  const locationIsExposed = await page.evaluate(({ x, y }) =>
    document.elementFromPoint(x, y)?.matches('[data-map-art-hit-area][aria-label^="Texto no mapa"]'), placement);
  assert.equal(locationIsExposed, true);
  await page.mouse.click(placement.x, placement.y, { label: "Place text in an exposed map area" });
  await wait((selector) => document.activeElement?.matches(selector), field);
  await page.fill(field, text);
}
function gate(gate, action) {
  return page.evaluate(({ gate, action }) => window.mesaRegression[action](gate), { gate, action });
}
const waitGate = (gate) => wait((key) => window.mesaRegression.pending(key) === 1, gate);
const writes = () => page.evaluate(() => window.mesaRegression.textWrites);
const closed = () => wait((selector) => !document.querySelector(selector), field);
const background = (selector) => page.evaluate((s) => getComputedStyle(document.querySelector(s)).backgroundColor, selector);

await begin("Fictional acknowledged text");
await gate("snapshot", "hold");
await page.keyboard.press("Control+Enter");
await waitGate("snapshot");
const [create] = await writes();
await other.waitForSelector(label(create.id));
await closed();
const handoff = await page.evaluate(({ selector, pending }) => ({
  pending: document.querySelector(pending)?.textContent,
  visibleBox: (() => {
    const item = document.querySelector(pending);
    const r = item?.getBoundingClientRect();
    return r && { x: r.x, y: r.y, width: r.width, height: r.height, visible: getComputedStyle(item).visibility };
  })(),
  confirmed: !!document.querySelector(selector),
}), { selector: label(create.id), pending });
assert.equal(handoff.confirmed, false);
assert.equal(handoff.pending, baseline ? undefined : create.text);
if (!baseline) {
  assert.equal(handoff.visibleBox.visible, "visible");
  assert.ok(Math.abs(handoff.visibleBox.x - 1040) <= 1 && Math.abs(handoff.visibleBox.y - 360) <= 1);
}
await save(baseline ? "before-gap" : "after-handoff");
await gate("snapshot", "release");
await page.waitForSelector(label(create.id));
assert.equal(await page.evaluate((s) => !!document.querySelector(s), pending), false);
console.log(JSON.stringify({ scenario: "ack-before-snapshot", anchor: create.anchor, handoff, peerPainted: true }));

if (!baseline) {
  assert.equal(await background(label(create.id)), "rgba(0, 0, 0, 0)");
  assert.notEqual(await background(label("caption")), "rgba(0, 0, 0, 0)");
  await save("after-confirmed");
  await begin("Fictional snapshot first");
  await gate("text-ack", "hold");
  await page.keyboard.press("Control+Enter");
  await waitGate("text-ack");
  const [, next] = await writes();
  await other.waitForSelector(label(next.id));
  await wait((s) => document.querySelector(s) && getComputedStyle(document.querySelector(s)).visibility === "hidden", label(next.id));
  assert.equal(await page.evaluate((s) => !!document.querySelector(s), field), true);
  await gate("text-ack", "release");
  await closed();
  await page.waitForSelector(label(next.id));
  assert.equal(await page.evaluate((s) => !!document.querySelector(s), pending), false);
  await other.reload();
  await other.waitForSelector(label(next.id));
  console.log(JSON.stringify({ scenario: "snapshot-before-ack", editorRetainedUntilAcknowledged: true, noDuplicatePaint: true, peerReload: true }));

  await page.dblclick(label(next.id));
  await wait((s) => document.activeElement?.matches(s), field);
  await page.fill(field, "Fictional updated text");
  await gate("snapshot", "hold");
  await page.keyboard.press("Control+Enter");
  await waitGate("snapshot");
  await closed();
  await wait((s) => document.querySelector(s)?.textContent === "Fictional updated text", pending);
  await other.waitForFunction((s) => document.querySelector(s)?.textContent === "Fictional updated text", label(next.id));
  await gate("snapshot", "release");
  await page.waitForSelector(label(next.id));
  assert.equal(await page.evaluate((s) => !!document.querySelector(s), pending), false);
  console.log(JSON.stringify({ scenario: "edit-ack-before-snapshot", displayedUpdatedWhileWaiting: true, writes: (await writes()).length }));
}

if (!baseline) {
  const backdrop = "[data-map-art-image]";
  await page.waitForSelector(backdrop);
  const spot = await page.evaluate(s => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.x + 14, y: r.y + 10 };
  }, backdrop);
  await page.click('button[aria-label="Texto"]');
  await page.mouse.click(spot.x, spot.y, { label: "Place a map text above the opaque backdrop" });
  await wait(s => document.activeElement?.matches(s), field);
  await page.fill(field, "Foreground text");
  await gate("snapshot", "hold");
  await page.keyboard.press("Control+Enter");
  await waitGate("snapshot");
  await closed();
  const ranks = await page.evaluate(({ backdrop, pending }) => {
    let image = document.querySelector(backdrop), item = document.querySelector(pending);
    const rank = (element) => {
      for (let node = element; node && !node.matches("[data-map-grid]"); node = node.parentElement) {
        const z = getComputedStyle(node).zIndex;
        if (z !== "auto") return Number(z);
      }
      return 0;
    };
    const r = image.getBoundingClientRect(), p = item.getBoundingClientRect();
    return { backgroundRank: rank(image), pendingRank: rank(item), overBackdrop: p.x > r.x && p.y > r.y && p.right < r.right && p.bottom < r.bottom };
  }, { backdrop, pending });
  assert.equal(ranks.overBackdrop, true);
  assert.ok(ranks.pendingRank > ranks.backgroundRank && ranks.backgroundRank > 0);
  await save("ack-over-opaque-backdrop");
  await gate("snapshot", "release");
  await wait(s => !document.querySelector(s), pending);
  console.log(JSON.stringify({ scenario: "opaque-backdrop-layer", ...ranks }));

  for (const observeBeforeRetry of [false, true]) {
    const before = (await writes()).length;
    await begin(observeBeforeRetry ? "Observed A" : "Not yet observed A");
    await gate("snapshot", "hold");
    await page.evaluate(() => { window.mesaRegression.loseNextTextAck = true; });
    await page.keyboard.press("Control+Enter");
    await waitGate("snapshot");
    const original = (await writes())[before];
    await other.waitForSelector(label(original.id));
    await wait(() => document.querySelector('[data-map-text-toolbar] [role="alert"]')?.textContent.includes("dropped"));
    if (observeBeforeRetry) {
      await gate("snapshot", "release");
      await wait(s => !!document.querySelector(s), label(original.id));
    }
    await page.fill(field, "New unsaved draft B");
    await page.keyboard.press("Control+Enter");
    await wait(() => document.querySelector('[data-map-text-toolbar] [role="alert"]')?.textContent.includes("outro conteúdo"));
    assert.equal(await page.evaluate(s => document.querySelector(s)?.value, field), "New unsaved draft B");
    assert.equal((await writes()).length, before + (observeBeforeRetry ? 1 : 2));
    if (!observeBeforeRetry) await gate("snapshot", "release");
    await page.keyboard.press("Escape");
    await closed();
    assert.equal(await page.evaluate(s => document.querySelector(s)?.textContent, label(original.id)), original.text);
    console.log(JSON.stringify({ scenario: "dropped-response-changed-draft", observeBeforeRetry, draftRetainedByConflict: true }));
  }
  await page.evaluate(() => window.mesaRegression.disconnectFixtureText());
  await wait(() => [...document.querySelectorAll('[role="alert"]')].some(el => el.textContent.includes("não estão atualizados")));
  assert.equal(await page.evaluate(s => !!document.querySelector(s), label(create.id)), true);
  await save("verified-text-stale");
  await page.evaluate(() => window.mesaRegression.reconnectFixtureText());
  await wait(() => ![...document.querySelectorAll('[role="alert"]')].some(el => el.textContent.includes("não estão atualizados")));
  console.log(JSON.stringify({ scenario: "cache-only-transition", verifiedPaintRetained: true, staleClearedByVerifiedSnapshot: true }));
}
