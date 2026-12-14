// Local fictional console in Ego, with two synthetic sessions and a reload.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { space, port = 19643, evidence } = stickyOptions;
const task = await taskSpace(space);
const page = task.page("p1");
const peer = (await task.pages()).some(p => p.label === "p2") ? task.page("p2") : await task.newPage();
const form = "[data-map-text-editor]";
const field = form + " textarea";
const viewport = "[data-map-viewport]";
const caption = '[data-map-text-label="caption"]';
const old = '[data-sticky-note="note"]';
const url = () => "http://127.0.0.1:" + port + "/tools/benchmarks/mesa-browser/regression.html?stickyNotes=1&layerList=1&artReload=1&room=" + randomUUID();
const wait = (who, fn, arg) => who.waitForFunction(fn, arg, { timeout: 10500 });
const writes = () => page.evaluate(() => window.mesaRegression.sceneWrites);
const capture = async (name) => { if (evidence) await page.screenshot({ path: evidence + "/" + name + ".png" }); };
if (evidence) await mkdir(evidence, { recursive: true });

async function metrics(p, width, height, mobile) {
  await p.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
}
async function click(selector, label) { await page.click(selector, { label }); }
async function tapAt(p) {
  await page.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y }] });
  await page.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}
async function hit(selector) {
  return page.evaluate(sel => {
    const e = document.querySelector(sel);
    if (!e) throw Error("Missing " + sel);
    const rect = e.getBoundingClientRect();
    for (let y = Math.max(3, rect.top + 5); y < Math.min(innerHeight - 3, rect.bottom - 4); y += 7)
      for (let x = Math.max(3, rect.left + 5); x < Math.min(innerWidth - 3, rect.right - 4); x += 7) {
        if (e.contains(document.elementFromPoint(x, y))) return { x, y };
      }
    throw Error("Covered " + sel);
  }, selector);
}
async function waitOpen() {
  await wait(page, sel => document.activeElement?.matches(sel), field);
  assert.equal(await page.evaluate(() => !!document.querySelector('[role="dialog"]')), false);
}
async function waitClose() { await wait(page, sel => !document.querySelector(sel), form); }
async function startNote(color = "Amarelo") {
  const entry = 'role:button[name="' + color + '"]';
  const piecesCommand = '[data-tabletop-mobile-command="pieces"]';
  if (await page.evaluate((s) => document.querySelector(s)?.getAttribute("aria-expanded") === "false", piecesCommand)) {
    await click(piecesCommand, "Open the mobile pieces panel");
  } else if (await page.evaluate(() => document.querySelector('[data-tabletop-zone="pieces"]')?.getAttribute("data-tray-mode") === "closed")) {
    await click('button[data-piece-toggle]', "Open the pieces tray");
  }
  if (!await page.evaluate(label => [...document.querySelectorAll('[data-tabletop-zone="pieces"] button')].some(b => b.textContent.trim() === label), color)) {
    await click('role:button[name="Anotações"]', "Open the notes tray");
  }
  await click(entry, "Choose sticky note color");
  await wait(page, sel => document.activeElement?.matches(sel), viewport);
}
const desktop = url();
await metrics(page, 1440, 900, false);
await metrics(peer, 1200, 800, false);
await peer.goto(desktop + "&role=player", { timeout: 25000 });
await peer.waitForSelector(old);
await page.goto(desktop, { timeout: 25000 });
await page.cdp("Page.bringToFront", {});
await page.waitForSelector(old);
await startNote();
await page.keyboard.press("Enter");
await waitOpen();
await page.keyboard.press("Control+Enter");
await waitClose();
assert.deepEqual(await writes(), []);
await startNote();
await page.keyboard.press("Enter");
await waitOpen();
await page.cdp("Input.insertText", { text: "Discarded sticky text" });
await page.keyboard.press("Escape");
await waitClose();
assert.deepEqual(await writes(), []);
await startNote();
const blank = await page.evaluate(sel => {
  const map = document.querySelector(sel);
  for (let y = 190; y < 340; y += 10)
    for (let x = 235; x < 485; x += 12) {
      const node = document.elementFromPoint(x, y);
      if (node && map.contains(node) && !node.closest('[data-map-control],[data-art-select-key],button')) return { x, y };
    }
  throw Error("No blank scene cell for the desktop note");
}, viewport);
await page.mouse.click(blank.x, blank.y, { label: "Place the square on the map" });
await waitOpen();
await page.cdp("Input.insertText", { text: "Fictional sticky text" });
await page.keyboard.press("Enter");
await page.cdp("Input.insertText", { text: "Second line" });
await click('button[aria-label="Opções: Tamanho da anotação"]', "Open note dimensions");
await page.selectOption('role:combobox[name="Tamanho da anotação"]', { label: "4 casas" });
const firstSize = await page.evaluate(sel => document.querySelector(sel).getBoundingClientRect().width, field);
await click('button[aria-label="Opções: Tamanho da fonte"]', "Open note font size");
await page.selectOption('role:combobox[name="Tamanho da fonte"]', { label: "24 px" });
assert.equal(await page.evaluate(sel => document.querySelector(sel).getBoundingClientRect().width, field), firstSize);
await click('button[aria-label="Opções: Cor da anotação"]', "Open paper color");
await page.focus(form + ' input[aria-label="Rosa"]');
await page.keyboard.press("Space");
await capture("1440-sticky-inline-style");
await page.evaluate(() => window.mesaRegression.hold("write"));
await page.focus(field);
await page.keyboard.press("Control+Enter");
await wait(page, () => window.mesaRegression.pending("write") === 1);
const camera = 'button[aria-label="Aumentar zoom"]';
await page.focus(camera);
assert.equal(await page.evaluate(sel => document.activeElement?.matches(sel), camera), true);
await page.evaluate(() => window.mesaRegression.release("write"));
await waitClose();
assert.equal(await page.evaluate(sel => document.activeElement?.matches(sel), camera), true,
  "the completed save must not pull focus back from the camera");
const commands = await writes();
assert.equal(commands.length, 1);
assert.deepEqual(commands[0].style, { size: 4, fontSize: 24 });
assert.equal(commands[0].text, "Fictional sticky text\nSecond line");
const added = '[data-sticky-note^="sticky-"]';
await wait(page, sel => document.querySelector(sel)?.textContent.includes("Fictional sticky text"), added);
await wait(peer, sel => document.querySelector(sel)?.textContent.includes("Fictional sticky text"), added);
const square = await page.evaluate(sel => {
  const e = document.querySelector(sel), r = e.getBoundingClientRect();
  return { w: r.width, h: r.height, color: getComputedStyle(e).backgroundColor };
}, added);
assert.equal(square.w, square.h);
assert.equal(square.color, "rgb(252, 231, 243)");

const legacy = await hit(old);
await page.mouse.click(legacy.x, legacy.y, { button: "right", label: "Open legacy note menu" });
await click('role:menuitem[name="Editar anotação"]', "Edit the note inline");
await wait(page, () => !document.querySelector('[role="menu"]'));
await waitOpen();
await page.fill(field, "Readable updated sticky note");
await page.evaluate(() => { window.mesaRegression.failWrite = true; });
await page.keyboard.press("Control+Enter");
await page.waitForSelector(form + ' [role="alert"]');
assert.equal(await page.evaluate(sel => document.querySelector(sel).value, field), "Readable updated sticky note");
await wait(peer, sel => document.querySelector(sel)?.textContent.includes("Synthetic note"), old);
await page.evaluate(() => { window.mesaRegression.failWrite = false; });
await page.keyboard.press("Control+Enter");
await waitClose();
assert.equal((await writes()).filter(x => x.type === "edit-scene-note").length, 2);
await wait(peer, sel => document.querySelector(sel)?.textContent.includes("Readable updated sticky note"), old);

const loc = await hit(caption);
await page.mouse.click(loc.x, loc.y, { button: "right", label: "Open text label menu" });
await click('role:menuitem[name="Editar texto"]', "Open inline text settings");
await waitOpen();
await click('button[aria-label="Opções: Tamanho da fonte"]', "Open text font size");
await page.selectOption('role:combobox[name="Tamanho da fonte"]', { label: "28 px" });
await click('button[aria-label="Opções: Cor do texto"]', "Open text color");
await page.focus(form + ' input[aria-label="Violeta"]');
await page.keyboard.press("Space");
await page.focus(field);
await page.keyboard.press("Control+Enter");
await waitClose();
const [styled] = await page.evaluate(() => window.mesaRegression.textWrites);
assert.equal(styled.type, "edit-text");
assert.deepEqual(styled.style, { fontSize: 28, color: "#d8b4fe" });
await wait(peer, sel => getComputedStyle(document.querySelector(sel)).color === "rgb(216, 180, 254)", caption);
await peer.reload({ timeout: 25000 });
await wait(peer, sel => document.querySelector(sel)?.textContent.includes("Readable updated sticky note"), old);
await wait(peer, sel => getComputedStyle(document.querySelector(sel)).color === "rgb(216, 180, 254)", caption);
assert.equal(await peer.evaluate(() => !!document.querySelector('[data-art-tool="text"]')), false);
const reclick = await hit(caption);
await page.mouse.click(reclick.x, reclick.y, { button: "right", label: "Reopen the label editor" });
await click('role:menuitem[name="Editar texto"]', "Open a separate label draft");
await waitOpen();
await page.fill(field, "Saved on leaving the label");
await startNote("Verde");
await wait(peer, sel => document.querySelector(sel)?.textContent.includes("Saved on leaving the label"), caption);
await page.keyboard.press("Enter");
await waitOpen();
assert.deepEqual(await page.evaluate(selector => [...document.querySelectorAll(selector)]
  .filter(e => e.getClientRects().length > 0).map(e => e.getAttribute("aria-label")), form), ["Adicionar anotação ao mapa"]);
await page.focus(viewport);
await page.keyboard.press("Escape");
await waitClose();
assert.equal((await writes()).length, 3); // one create and two edit attempts, no write from canceled placement
assert.equal(await page.evaluate(() => window.mesaRegression.textWrites.length), 2);

const notePoint = await hit(old), textPoint = await hit(caption);
await page.keyboard.down("Shift");
try {
  await page.mouse.click(notePoint.x, notePoint.y, { label: "Select square for grouping" });
  await page.mouse.click(textPoint.x, textPoint.y, { label: "Select styled text too" });
} finally { await page.keyboard.up("Shift"); }
await page.waitForSelector('role:button[name="Agrupar"]');
const bounds = await page.evaluate(({old,caption}) => {
  const chosen = [...document.querySelectorAll("[data-group-member-selected]")].map(e=>e.getBoundingClientRect());
  return [old,caption].map(s => {
    const r = document.querySelector(s).getBoundingClientRect();
    return chosen.some(box => Math.abs(box.width-r.width) <= 2 && Math.abs(box.height-r.height) <= 2 &&
      Math.abs(box.x-r.x) <= 2 && Math.abs(box.y-r.y) <= 2);
  });
}, {old,caption});
assert.deepEqual(bounds,[true,true]);
await capture("1440-committed-sticky-and-title");
console.log(JSON.stringify({ viewport: "1440x900", input: "keyboard and mouse", transport: "two synthetic browser pages",
  blank: 0, escape: 0, oneCreate: true, avoidedStealingFocusAfterSave: true, editConflictDraftRetained: true, independentSizeAndFont: true, square, textStyle: styled.style, groupSelectionUsesActualBounds: true, outsideCommitBeforeNewDraft: true, peerReload: true }));

await metrics(page, 390, 844, true);
await page.goto(url(), { timeout: 25000 });
await page.cdp("Page.bringToFront", {});
await page.waitForSelector(old);
await startNote("Verde");
const touch = await page.evaluate(sel => {
  const map = document.querySelector(sel);
  const blank = (x, y) => {
    const hit = document.elementFromPoint(x, y);
    return hit && map.contains(hit) && !hit.closest(
      '[data-map-control], [data-art-select-key], [data-encounter-token], [data-encounter-participant-id], button'
    );
  };
  // Chromium adjusts taps toward nearby clickable targets. Pick a real empty
  // patch around the tap, not merely a background pixel beside a group chip.
  const clearance = [-28, 0, 28];
  for (let y = 185; y < innerHeight - 180; y += 12)
    for (let x = 105; x < innerWidth - 75; x += 11) {
      if (clearance.every(dx => clearance.every(dy => blank(x + dx, y + dy)))) return { x, y };
    }
  throw Error("No accessible mobile placement point");
}, viewport);
await tapAt(touch);
await waitOpen();
await page.cdp("Input.insertText", { text: "Nota no toque" });
await capture("390-sticky-inline");
const mobileSubmit = '[data-tabletop-zone="text-formatting"] button[aria-label="Salvar anotação"]';
await wait(page, s => {
  const button = document.querySelector(s), rect = button?.getBoundingClientRect();
  return !!rect && !button.disabled && button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
}, mobileSubmit);
await tapAt(await hit(mobileSubmit));
await waitClose();
assert.equal((await writes()).length, 1);
await wait(page, sel => document.querySelector(sel)?.textContent.includes("Nota no toque"), added);
console.log(JSON.stringify({ viewport: "390x844", input: "CDP touch", writes: 1, inlineFocus: true, physicalKeyboard: false }));
