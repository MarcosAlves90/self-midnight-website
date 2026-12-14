// Local synthetic two-session regression. Call via Ego in a disposable space.
const { strict: assert } = await import("node:assert");
const fs = await import("node:fs/promises");
const {
  space,
  actor,
  peer,
  port = 19649,
  baselinePort,
  evidence,
} = directNoteOptions;
const t = await taskSpace(space),
  page = t.page(actor),
  other = t.page(peer);
const tabs = await t.tabs();
for (const id of [actor, peer])
  assert.equal(tabs.find((tab) => tab.label === id)?.openedBy, "agent");
const note = '[data-sticky-note="note"]';
const field = "[data-map-text-editor] textarea";
const form = "[data-map-text-editor]";
const toolbar = "[data-map-text-toolbar]";
const caption = '[data-map-text-label="caption"]';
const url = (p, room) =>
  `http://127.0.0.1:${p}/tools/benchmarks/mesa-browser/regression.html?stickyNotes=1&layerList=1&artReload=1&room=${room}`;
const wait = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 20000 });
const idle = () => wait(page, (s) => !document.querySelector(s), form);
const open = () => wait(page, (s) => document.activeElement?.matches(s), field);
const writes = () => page.evaluate(() => window.mesaRegression.sceneWrites);
const rect = (p, selector) =>
  p.evaluate(
    (s) => document.querySelector(s)?.getBoundingClientRect().toJSON(),
    selector,
  );
const screenshot = (name) =>
  evidence && page.screenshot({ path: `${evidence}/${name}.png` });
if (evidence) await fs.mkdir(evidence, { recursive: true });

const metrics = (p, width, height, mobile) =>
  p
    .cdp("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      mobile,
      deviceScaleFactor: 1,
    })
    .then(() =>
      p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile }),
    );
const menu = async (p, target, action) => {
  await p.click(target, {
    button: "right",
    label: "Open the tabletop object menu",
  });
  if (["Travar posição", "Destravar posição"].includes(action)) {
    await p.focus('loc=role:menuitem[name*="Mestre"]');
    await p.keyboard.press("ArrowRight");
  }
  await p.click(`loc=role:menuitem[name*="${action}"]`, { label: action });
};
const hit = (p, selector) =>
  p.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) throw Error("Missing " + s);
    const b = el.getBoundingClientRect();
    const center = { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 };
    if (el.contains(document.elementFromPoint(center.x, center.y)))
      return center;
    for (
      let y = Math.max(3, b.top + 7);
      y < Math.min(innerHeight - 3, b.bottom - 5);
      y += 6
    )
      for (
        let x = Math.max(3, b.left + 7);
        x < Math.min(innerWidth - 3, b.right - 5);
        x += 6
      )
        if (el.contains(document.elementFromPoint(x, y))) return { x, y };
    throw Error("No visible input target: " + s);
  }, selector);
const tap = async (p, selector) => {
  const point = await hit(p, selector);
  await p.cdp("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [point],
  });
  await p.cdp("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
};

if (baselinePort) {
  await metrics(page, 1440, 900, false);
  await page.goto(url(baselinePort, crypto.randomUUID()), { timeout: 45000 });
  await page.waitForSelector(note);
  await page.dblclick(note, { label: "Try the old double click" });
  assert.equal(
    await page.evaluate((s) => !!document.querySelector(s), form),
    false,
  );
  await screenshot("before-double-click");
}
const desktop = url(port, crypto.randomUUID());
await metrics(page, 1440, 900, false);
await metrics(other, 1200, 800, false);
await other.goto(desktop, { timeout: 45000 });
await page.goto(desktop, { timeout: 45000 });
await page.cdp("Page.bringToFront", {});
await page.waitForSelector(note);
await page.click(note, { label: "Select a note only" });
assert.equal(
  await page.evaluate((s) => !!document.querySelector(s), form),
  false,
);
assert.equal((await writes()).length, 0);
const original = await rect(page, note);
await page.dblclick(note, { label: "Edit the note in place" });
await open();
const editor = await rect(page, field);
for (const dimension of ["left", "top", "width", "height"])
  assert.ok(Math.abs(original[dimension] - editor[dimension]) < 0.6);
assert.ok((await rect(page, toolbar)).bottom < editor.top);
await page.keyboard.press("Enter");
await page.cdp("Input.insertText", { text: "Second fictional line" });
assert.equal(
  await page.evaluate((s) => document.querySelector(s).value, field),
  "Synthetic note\nSecond fictional line",
);
assert.equal((await writes()).length, 0);
await page.click('loc=role:button[name="Negrito"]', {
  label: "Toggle whole-note bold",
});
await page.click('loc=role:button[name="Itálico"]', {
  label: "Toggle whole-note italics",
});
await page.click('[aria-label="Opções: Alinhamento do texto"]', {
  label: "Open note alignment options",
});
await page.click('loc=role:button[name="Centralizar"]', {
  label: "Center the note text",
});
await page.click('[aria-label="Opções: Tamanho da fonte"]');
await page.selectOption('loc=role:combobox[name="Tamanho da fonte"]', {
  label: "24 px",
});
const afterFont = await rect(page, field);
assert.equal(afterFont.width, editor.width);
await page.click('[aria-label="Opções: Tamanho da anotação"]');
await page.selectOption('loc=role:combobox[name="Tamanho da anotação"]', {
  label: "4 casas",
});
assert.ok((await rect(page, field)).width > editor.width);
await page.click('[aria-label="Opções: Cor da anotação"]');
await page.focus(toolbar + ' input[aria-label="Rosa"]');
await page.keyboard.press("Space");
await page.click('[aria-label="Opções: Cor do texto"]');
await page.focus(toolbar + ' input[aria-label="Vermelho"]');
await page.keyboard.press("Space");
await screenshot("after-formatting");
const styled = await page.evaluate((s) => {
  const r = getComputedStyle(document.querySelector(s));
  return {
    align: r.textAlign,
    weight: r.fontWeight,
    italic: r.fontStyle,
    color: r.color,
    background: r.backgroundColor,
  };
}, field);
assert.deepEqual(styled, {
  align: "center",
  weight: "700",
  italic: "italic",
  color: "rgb(127, 29, 29)",
  background: "rgb(252, 231, 243)",
});
assert.equal((await writes()).length, 0);
await page.focus(field);
await page.keyboard.press("Control+Enter");
await idle();
const [saved] = await writes();
assert.equal(saved.text, "Synthetic note\nSecond fictional line");
assert.equal(saved.color, "pink");
assert.deepEqual(saved.style, {
  size: 4,
  fontSize: 24,
  color: "#7f1d1d",
  bold: true,
  italic: true,
  align: "center",
});
await wait(
  other,
  (s) =>
    document.querySelector(s)?.textContent.includes("Second fictional line"),
  note,
);
await other.reload({ timeout: 45000 });
await wait(
  other,
  (s) =>
    document.querySelector(s)?.textContent.includes("Second fictional line"),
  note,
);
assert.equal(
  await other.evaluate(
    (s) => getComputedStyle(document.querySelector(s)).fontStyle,
    note,
  ),
  "italic",
);

await page.cdp("Page.bringToFront", {});
await menu(page, note, "Editar anotação");
await open();
await page.keyboard.press("Control+Enter");
await idle();
assert.equal((await writes()).length, 1);
await page.dblclick(note, { label: "Open editor before remote lock" });
await open();
await page.fill(field, "Unsaved draft survives the lock");
await other.cdp("Page.bringToFront", {});
await menu(other, note, "Travar posição");
await wait(
  other,
  (s) => document.querySelector(s)?.ariaLabel.includes("posição travada"),
  note,
);
await page.cdp("Page.bringToFront", {});
await wait(page, (s) => document.querySelector(s)?.readOnly, field);
assert.equal(
  await page.evaluate((s) => document.querySelector(s).value, field),
  "Unsaved draft survives the lock",
);
await page.focus(field);
await page.keyboard.press("Control+Enter");
assert.equal((await writes()).length, 1);
await page.keyboard.press("Escape");
await idle();
await page.dblclick(note, { label: "Confirm locked note cannot edit" });
assert.equal(
  await page.evaluate((s) => !!document.querySelector(s), form),
  false,
);
await menu(page, note, "Destravar posição");
await wait(
  page,
  (s) => !document.querySelector(s)?.ariaLabel.includes("posição travada"),
  note,
);
await page.dblclick(note, { label: "Reopen the unlocked note" });
await open();
await page.fill(field, "Saved by clicking outside");
const empty = await page.evaluate(() => {
  for (let y = 195; y < 285; y += 8)
    for (let x = 200; x < 400; x += 8) {
      const el = document.elementFromPoint(x, y);
      if (
        el?.closest("[data-map-viewport]") &&
        !el.closest("[data-map-control],[data-art-select-key],button")
      )
        return { x, y };
    }
  throw Error("No empty map region");
});
await page.mouse.click(empty.x, empty.y, {
  label: "Save by leaving the editor",
});
await idle();
assert.ok((await writes()).some((c) => c.text === "Saved by clicking outside"));

await page.dblclick(caption, { label: "Edit plain map text" });
await open();
await page.fill(field, "Plain map label");
await page.click('loc=role:button[name="Itálico"]', {
  label: "Apply shared text formatting",
});
await page.focus(field);
await page.keyboard.press("Control+Enter");
await idle();
await wait(
  other,
  (s) => document.querySelector(s)?.textContent === "Plain map label",
  caption,
);
assert.equal(
  await other.evaluate(
    (s) => getComputedStyle(document.querySelector(s)).fontStyle,
    caption,
  ),
  "italic",
);
const textWrites = await page.evaluate(() => window.mesaRegression.textWrites);
assert.equal(textWrites.length, 1);
assert.equal(textWrites[0].style.italic, true);
assert.equal("background" in textWrites[0].style, false);
await page.dblclick(note, { label: "Keep the draft through zoom" });
await open();
await page.fill(field, "Unsaved while zooming");
const atNormal = await rect(page, field);
const zoomIn = 'button[aria-label="Aumentar zoom"]',
  zoomOut = 'button[aria-label="Reduzir zoom"]';
for (let i = 0; i < 8; i++) await page.click(zoomOut);
await wait(
  page,
  ({ s, w }) => document.querySelector(s).getBoundingClientRect().width < w,
  { s: field, w: atNormal.width },
);
const atMin = await rect(page, field);
for (let i = 0; i < 18; i++) await page.click(zoomIn);
await wait(
  page,
  ({ s, w }) => document.querySelector(s).getBoundingClientRect().width > w,
  { s: field, w: atNormal.width },
);
const atMax = await rect(page, field);
assert.ok(atMin.width < atNormal.width && atMax.width > atNormal.width);
assert.equal(
  await page.evaluate((s) => document.querySelector(s).value, field),
  "Unsaved while zooming",
);
const zoomedToolbar = await rect(page, toolbar);
assert.ok(zoomedToolbar.top >= 0 && zoomedToolbar.bottom <= 901);
await screenshot("after-max-zoom");
await page.focus(field);
await page.keyboard.press("Escape");
await idle();
assert.ok(!(await writes()).some((c) => c.text === "Unsaved while zooming"));
console.log(
  JSON.stringify({
    viewport: "1440x900",
    original,
    editor,
    styled,
    saved,
    afterFont,
    peerReload: true,
    remoteLockRejected: true,
    outsideSave: true,
    zoom: [atMin.width, atNormal.width, atMax.width],
    textWrites,
  }),
);

const mobile = url(port, crypto.randomUUID());
await metrics(page, 390, 844, true);
await page.goto(mobile, { timeout: 45000 });
await page.waitForSelector(note);
await tap(page, note);
await page.focus(note);
await page.keyboard.press("F2");
await open();
await page.keyboard.press("Escape");
await idle();
await page.reload({ timeout: 45000 });
await page.waitForSelector(note);
await tap(page, note);
await wait(
  page,
  (s) => document.querySelector(s)?.getAttribute("aria-pressed") === "true",
  note,
);
const noteActions =
  '[data-canvas-menu-button="hud"][aria-label^="Abrir ações: Anotação"]';
await page.waitForSelector(noteActions);
await tap(page, noteActions);
await page.waitForSelector('loc=role:menuitem[name="Editar anotação"]');
const editTouch = await page.evaluate(() => {
  const item = [...document.querySelectorAll('[role="menuitem"]')].find((el) =>
    el.textContent.includes("Editar anotação"),
  );
  if (!item) throw Error("No touch alternative for edit");
  const r = item.getBoundingClientRect();
  return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 };
});
await page.cdp("Input.dispatchTouchEvent", {
  type: "touchStart",
  touchPoints: [editTouch],
});
await page.cdp("Input.dispatchTouchEvent", {
  type: "touchEnd",
  touchPoints: [],
});
await open();
const mobileToolbar = await rect(page, toolbar);
assert.ok(
  mobileToolbar.left >= 0 &&
    mobileToolbar.right <= 391 &&
    mobileToolbar.top >= 0 &&
    mobileToolbar.bottom <= 845,
);
await page.fill(field, "Mobile alternative");
const mobileSave = toolbar + ' button[aria-label="Salvar anotação"]';
await wait(page, (selector) => {
  const button = document.querySelector(selector);
  if (!button || button.disabled) return false;
  const box = button.getBoundingClientRect();
  return button.contains(
    document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2),
  );
}, mobileSave);
await tap(page, mobileSave);
await idle();
await wait(
  page,
  (s) => document.querySelector(s)?.textContent === "Mobile alternative",
  note,
);
await screenshot("after-mobile-committed");
await other.goto(mobile + "&role=player", { timeout: 45000 });
await other.waitForSelector(note);
await other.dblclick(note, { label: "Check the player cannot edit" });
assert.equal(
  await other.evaluate((s) => !!document.querySelector(s), form),
  false,
);
console.log(
  JSON.stringify({
    viewport: "390x844",
    mobileToolbar,
    mobileSaved: true,
    unauthorizedDoubleClickRejected: true,
  }),
);

await other.goto(
  url(port, crypto.randomUUID()) + "&role=player&noteOverflow=1",
  { timeout: 45000 },
);
await other.waitForSelector(note);
await menu(other, note, "Ver anotação completa");
const reader = '[role="dialog"]';
await other.waitForSelector(reader);
const readable = await other.evaluate(
  (sel) => ({
    modal: document.querySelector(sel)?.getAttribute("aria-modal"),
    backdrop: !!document.querySelector('[data-slot="dialog-overlay"]'),
    content: document.querySelector(sel)?.innerText,
  }),
  reader,
);
assert.ok(readable.modal !== "true" && !readable.backdrop);
assert.equal(
  readable.content.split("Conteúdo sintético da anotação.").length - 1,
  12,
);
await other.keyboard.press("Escape");
await wait(other, (s) => !document.querySelector(s), reader);
console.log(
  JSON.stringify({ role: "player", fullNoteNonmodal: true, readLines: 12 }),
);
