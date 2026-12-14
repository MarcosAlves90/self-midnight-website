// Opt-in local console with synthetic accounts. Not production or a physical phone.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { space, port = 19635, evidence } = inlineTextOptions;
assert(Number.isInteger(space) && Number.isInteger(port));
const task = await taskSpace(space);
const page = task.page("p1");
const peer = (await task.pages()).some(p => p.label === "p2") ? task.page("p2") : await task.newPage();
const field = '[data-map-text-editor] textarea';
const form = '[data-map-text-editor]';
const tool = 'button[aria-label="Texto"]';
const surface = '[data-map-art-hit-area][aria-label^="Texto no mapa"]';
const caption = '[data-map-text-label="caption"]';
const wait = (who, fn, arg) => who.waitForFunction(fn, arg, { timeout: 9000 });
const writes = () => page.evaluate(() => window.mesaRegression.textWrites);
const freshUrl = () => "http://127.0.0.1:" + port + "/tools/benchmarks/mesa-browser/regression.html?artReload=1&room=" + randomUUID();
const snapshot = async (name) => {
  if (evidence) await page.screenshot({ path: evidence + "/" + name + ".png" });
};
if (evidence) await mkdir(evidence, { recursive: true });
function showText(who, selector, value) {
  return wait(who, ({ selector, value }) => document.querySelector(selector)?.textContent === value, { selector, value });
}
async function metrics(who, width, height, mobile) {
  await who.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await who.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
}
async function click(who, selector, label) {
  await who.click(selector, { label });
}
async function tap(who, point) {
  await who.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: point.x, y: point.y }] });
  await who.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}
async function locationOf(who, selector) {
  return who.evaluate(sel => {
    const rect = document.querySelector(sel)?.getBoundingClientRect();
    if (!rect) throw Error("Missing " + sel);
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }, selector);
}
async function focused() {
  await wait(page, sel => document.activeElement?.matches(sel), field);
  assert.equal(await page.evaluate(() => !!document.querySelector('[role="dialog"]')), false);
}
async function close() {
  await wait(page, sel => !document.querySelector(sel), field);
}
const desktop = freshUrl();
await metrics(page, 1440, 900, false);
await metrics(peer, 1100, 800, false);
await peer.goto(desktop + "&role=player");
await peer.waitForSelector(caption);
await page.goto(desktop);
await page.cdp("Page.bringToFront", {});
await page.waitForSelector(caption);
await click(page, tool, "Choose text drawing tool");
await page.waitForSelector(surface);
await page.keyboard.press("Enter");
await focused();
await page.keyboard.press("Control+Enter");
await close();
assert.deepEqual(await writes(), []);
await click(page, tool, "Choose text tool again");
await page.keyboard.press("Enter");
await focused();
await page.cdp("Input.insertText", { text: "Cancel this text" });
await page.keyboard.press("Escape");
await close();
assert.deepEqual(await writes(), []);
await click(page, tool, "Return to text tool");
await page.keyboard.press("Enter");
await focused();
await page.cdp("Input.insertText", { text: "Cancel outside the editor" });
await page.focus(surface);
await page.keyboard.press("Escape");
await close();
assert.deepEqual(await writes(), []);
await click(page, tool, "Create a new map label");
await page.keyboard.press("Enter");
await focused();
assert.equal(await page.evaluate(sel => document.querySelector(sel).value, field), "");
await page.cdp("Input.insertText", { text: "Fictional first line" });
await page.keyboard.press("Enter");
await page.cdp("Input.insertText", { text: "Fictional second line" });
const createdText = "Fictional first line\nFictional second line";
assert.equal(await page.evaluate(sel => document.querySelector(sel)?.value, field), createdText);
await snapshot("1440-inline-create");
await page.evaluate(() => { window.mesaRegression.hold("write"); });
await page.keyboard.press("Control+Enter");
await wait(page, () => window.mesaRegression.pending("write") === 1);
await page.focus(surface);
await page.keyboard.press("Escape");
assert.equal(await page.evaluate(sel => document.querySelector(sel)?.value, field), createdText);
assert.equal((await writes()).length, 1);
const camera = 'button[aria-label="Aumentar zoom"]';
await page.focus(camera);
await page.evaluate(() => { window.mesaRegression.release("write"); });
await close();
assert.equal(await page.evaluate(sel => document.activeElement?.matches(sel), camera), true);
assert.equal(await page.evaluate(sel => document.querySelector(sel).getAttribute("aria-pressed"), tool), "false");
const [command] = await writes();
assert.equal((await writes()).length, 1);
assert.equal(command.type, "create-text");
assert.equal(command.text, createdText);
const created = '[data-map-text-label="' + command.id + '"]';
await showText(page, created, createdText);
await showText(peer, created, createdText);
assert.equal(await peer.evaluate(sel => !!document.querySelector(sel), tool), false);
const initialSpot = await locationOf(page, caption);
await click(page, 'button[aria-label="Aumentar zoom"]', "Zoom before editing text");
await wait(page, ({ caption, initialSpot }) => {
  const rect = document.querySelector(caption).getBoundingClientRect();
  return Math.abs(rect.x + rect.width / 2 - initialSpot.x) > 1 ||
    Math.abs(rect.y + rect.height / 2 - initialSpot.y) > 1;
}, { caption, initialSpot });
const before = await page.evaluate(sel => {
  const rect = document.querySelector(sel).getBoundingClientRect();
  return { left: rect.left, top: rect.top };
}, caption);
const point = await locationOf(page, caption);
await page.mouse.click(point.x, point.y, { button: "right", label: "Open existing text menu" });
await click(page, 'role:menuitem[name="Editar texto"]', "Edit existing map text");
await wait(page, () => !document.querySelector('[role="menu"]'));
await focused();
const editorBox = await page.evaluate(sel => document.querySelector(sel).getBoundingClientRect().toJSON(), form);
assert.ok(Math.abs(editorBox.left - before.left) <= 1 && Math.abs(editorBox.top - before.top) <= 1);
await page.fill(field, "Revised fictional label");
await page.evaluate(() => { window.mesaRegression.failWrite = true; });
await page.keyboard.press("Control+Enter");
await page.waitForSelector('[data-map-text-editor] [role="alert"]');
assert.equal(await page.evaluate(sel => document.querySelector(sel).value, field), "Revised fictional label");
await showText(peer, caption, "Synthetic caption");
await snapshot("1440-inline-conflict");
await page.evaluate(() => { window.mesaRegression.failWrite = false; });
await page.keyboard.press("Control+Enter");
await close();
assert.deepEqual((await writes()).map(command => command.type), ["create-text", "edit-text", "edit-text"]);
assert.equal((await writes())[2].target.revision, 0);
await showText(peer, caption, "Revised fictional label");
await peer.reload();
await showText(peer, caption, "Revised fictional label");
await showText(peer, created, createdText);
console.log(JSON.stringify({ viewport: "1440x900", transport: "synthetic two-page fixture", blank: 0, editorEscape: 0, surfaceEscape: 0, pendingEscapePreserved: true, asyncSaveRetainsOutsideFocus: true,
  createWrites: 1, multiline: true, attemptedEditWrites: 2, savedEdits: 1, conflictDraftRetained: true, anchoredAfterZoom: true, peerReload: true }));

await metrics(page, 390, 844, true);
await page.goto(freshUrl());
await page.cdp("Page.bringToFront", {});
await page.waitForSelector(caption);
const mobileTools = '[data-tabletop-mobile-command="tools"]';
await page.waitForSelector(mobileTools);
await tap(page, await locationOf(page, mobileTools));
await page.waitForSelector(tool);
await tap(page, await locationOf(page, tool));
await page.waitForSelector(surface);
const nearEdge = await page.evaluate(sel => {
  const rect = document.querySelector(sel).getBoundingClientRect();
  for (let y = Math.min(innerHeight - 6, rect.bottom - 6); y > 240; y -= 8)
    for (let x = Math.min(innerWidth - 6, rect.right - 6); x > 110; x -= 8) {
      if (document.elementFromPoint(x, y)?.matches(sel)) return { x, y };
    }
  throw Error("No unobstructed mobile map anchor");
}, surface);
await tap(page, nearEdge);
await focused();
await page.cdp("Input.insertText", { text: "Mobile edge draft" });
await page.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 480, deviceScaleFactor: 1, mobile: true });
await wait(page, sel => {
  const rect = document.querySelector(sel)?.getBoundingClientRect();
  return rect && rect.bottom <= innerHeight && rect.right <= innerWidth && rect.top >= 0 && rect.left >= 0;
}, form);
await snapshot("390-inline-reduced-height");
const save = '[data-tabletop-zone="text-formatting"] button[aria-label="Salvar texto"]';
await wait(page, sel => {
  const button = document.querySelector(sel), r = button?.getBoundingClientRect();
  return !!r && button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
}, save);
const savePoint = await locationOf(page, save);
assert.equal(await page.evaluate(({ point, selector }) =>
  document.elementFromPoint(point.x, point.y)?.closest(selector) !== null, { point: savePoint, selector: save }), true);
await tap(page, savePoint);
await close();
assert.equal((await writes()).length, 1);
assert.equal((await writes())[0].text, "Mobile edge draft");
console.log(JSON.stringify({ viewport: "390x844 to 390x480", transport: "synthetic fixture", touch: "CDP",
  editorFitsAfterHeightChange: true, writes: 1, physicalKeyboard: false }));
