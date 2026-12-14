// Opt-in synthetic staging board; no application account or deployed table.
const { strict: assert } = await import("node:assert");
const { mkdir } = await import("node:fs/promises");
const { space, port = 19644, evidence } = positionOptions;
assert(Number.isInteger(space) && Number.isInteger(port) && port > 1024 && port < 65536);
const page = (await taskSpace(space)).page("p1");
const url = "http://127.0.0.1:" + port + "/tools/benchmarks/mesa-browser/regression.html?positionControls=1";
if (evidence) await mkdir(evidence, { recursive: true });
const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 5500 });

const cases = [
  { kind: "token", target: '[data-encounter-participant-id="lead"]', name: "Synthetic Lead", command: "set-position", menu: "Abrir ações de Synthetic Lead" },
  { kind: "remote", target: '[data-remote-vehicle-id="lead"]', name: "Synthetic Rover", command: "set-vehicle-position", menu: "Abrir ações do veículo de Synthetic Lead" },
  { kind: "marker", target: "[data-scene-marker-surface]", name: "Anotação: Synthetic note", command: "move-scene-marker", menu: "Abrir ações: Anotação: Synthetic note" },
  { kind: "image", target: '[data-art-select-key="image:parchment"]', name: "imagem no mapa", art: "image:parchment", menu: "Opções da imagem" },
  { kind: "stroke", target: '[data-art-select-key="stroke:ink"]', name: "desenho no mapa", art: "stroke:ink", menu: "Opções da marcação" },
  { kind: "text", target: '[data-map-text-label="caption"]', name: "texto no mapa", art: "text:caption", menu: "Opções do texto" },
];

function hit(selector) {
  return page.evaluate((sel) => {
    const node = document.querySelector(sel);
    if (!node) throw new Error("Missing target: " + sel);
    const box = node.getBoundingClientRect();
    let best;
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    for (let y = Math.max(2, box.top - 1); y <= Math.min(innerHeight - 2, box.bottom + 1); y += 1) {
      for (let x = Math.max(2, box.left); x < Math.min(innerWidth - 2, box.right); x += 2) {
        const target = document.elementFromPoint(x, y);
        if (!target || !node.contains(target)) continue;
        const distance = Math.hypot(x - center.x, y - center.y);
        if (!best || distance < best.distance) best = { x, y, distance };
      }
    }
    if (!best) throw new Error("No exposed hit: " + sel);
    return best;
  }, selector);
}
async function tap(point) {
  await page.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: point.x, y: point.y, id: 1 }] });
  await page.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}
const writes = () => page.evaluate(() => ({
  board: window.mesaRegression.writes, art: window.mesaRegression.artWrites,
}));

for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true]]) {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
  for (const item of cases) {
    await page.goto(url);
    await page.cdp("Page.bringToFront", {});
    await page.waitForSelector(item.target);
    await page.waitForSelector("[data-map-art-image]");
    const point = await hit(item.target);
    if (mobile) {
      await tap(point);
      const menu = 'button[aria-label="' + item.menu + '"]';
      await page.waitForSelector(menu);
      await page.focus(menu);
      await page.keyboard.press("Enter");
    } else await page.mouse.click(point.x, point.y, { button: "right", label: "Open piece context menu" });
    await page.waitForSelector('[role="menu"]');
    if (!mobile) {
      const master = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].some(e =>
        e.querySelector("span.min-w-0")?.textContent.trim() === "Mestre"));
      if (master) {
        await page.focus('role:menuitem[name="Mestre Só GM"]');
        await page.keyboard.press("ArrowRight");
        await wait(() => [...document.querySelectorAll('[role="menuitem"]')].some(el =>
          /Travar posição|Destravar posição/.test(el.textContent)));
      }
    }
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].some(e =>
      e.querySelector("span.min-w-0")?.textContent.trim() === "Mover")), false, item.kind + " context has no generic Move");
    await page.keyboard.press("Escape");
    if (await page.evaluate(() => !!document.querySelector('[role="menu"]'))) await page.keyboard.press("Escape");
    await wait(() => !document.querySelector('[role="menu"]'));
    if (!mobile) await page.mouse.click(point.x, point.y, { label: "Select piece on map" });
    const selector = '[data-canvas-position-trigger][aria-label="Ajustar posição de ' + item.name + '"]';
    await page.waitForSelector(selector);
    assert.deepEqual(await writes(), { board: [], art: [] });
    if (mobile) await tap(await hit(selector));
    else {
      await page.focus(selector);
      await page.keyboard.press("Enter");
    }
    await page.waitForSelector('[role="dialog"]');
    if (evidence) await page.screenshot({ path: evidence + "/" + width + "-" + item.kind + "-position.png" });
    if (mobile) await tap(await hit('button[aria-label="Direita"]'));
    else {
      await page.focus('role:button[name="Direita"]');
      await page.keyboard.press("Enter");
    }
    assert.deepEqual(await writes(), { board: [], art: [] }, "changing the proposal must not write");
    if (mobile) {
      const confirm = await page.evaluate(() => {
        const box = [...document.querySelectorAll('[role="dialog"] button')].find(e => e.textContent === "Confirmar movimento").getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      });
      await tap(confirm);
    } else {
      await page.focus('role:button[name="Confirmar movimento"]');
      await page.keyboard.press("Enter");
    }
    await wait(() => !document.querySelector('[role="dialog"]'));
    const trace = await writes();
    if (item.art) {
      assert.equal(trace.art.length, 1);
      assert.equal(trace.art[0].target, item.art);
      assert.equal(trace.board.length, 0);
    } else {
      assert.equal(trace.board.length, 1);
      assert.equal(trace.board[0].type, item.command);
      assert.equal(trace.art.length, 0);
    }
    if (!mobile) await wait(sel => document.activeElement?.matches(sel), selector);
    console.log(JSON.stringify({ kind: item.kind, viewport: width + "x" + height, transport: "synthetic fixture",
      input: mobile ? "CDP touch emulation" : "keyboard confirmation", contextMoveAbsent: true,
      writes: trace, restoredFocus: !mobile ? true : "keyboard-only assertion" }));
  }
}

await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
for (const item of cases.slice(0, 2)) {
  await page.goto(url);
  await page.waitForSelector(item.target);
  await page.waitForSelector('[data-map-art-image]');
  const gridButton = '[data-canvas-position-trigger][aria-label="Ajustar posição de ' + item.name + '"]';
  const selectedImage = '[data-canvas-position-trigger][aria-label="Ajustar posição de imagem no mapa"]';
  const gridPoint = await hit(item.target);
  await page.mouse.click(gridPoint.x, gridPoint.y, { label: "Select grid piece" });
  await page.waitForSelector(gridButton);
  const artPoint = await hit(cases[3].target);
  await page.mouse.click(artPoint.x, artPoint.y, { label: "Select artwork instead" });
  await page.waitForSelector(selectedImage);
  assert.equal(await page.evaluate(sel => !!document.querySelector(sel), gridButton), false);
  await page.evaluate(() => window.mesaRegression.removeImageSnapshot());
  await wait(() => !document.querySelector('[data-map-art-image]'));
  await wait(() => !document.querySelector("[data-canvas-selection-toolbar]"));
  assert.equal(await page.evaluate(sel => !!document.querySelector(sel), gridButton), false);
  assert.equal(await page.evaluate(sel => !!document.querySelector(sel), selectedImage), false);
  assert.deepEqual(await writes(), { board: [], art: [] });
  if (evidence) await page.screenshot({ path: evidence + "/1440-" + item.kind + "-dock-cleared.png" });
  console.log(JSON.stringify({ kind: item.kind, viewport: "1440x900", artDeletedBySnapshot: true, gridDockRestored: false, selectionCleared: true, writes: await writes() }));
}

await page.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
await page.goto(url + "&role=player");
await page.waitForSelector('[data-map-art-image]');
assert.equal(await page.evaluate(() => document.querySelectorAll('[data-canvas-position-trigger]').length), 0);
console.log(JSON.stringify({ reader: "player", positionControls: 0, transport: "synthetic fixture" }));
