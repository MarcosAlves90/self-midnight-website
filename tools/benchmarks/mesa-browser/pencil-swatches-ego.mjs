// Local synthetic console on Ego Browser; no physical touchscreen or production table.
const { strict: assert } = await import("node:assert");
const { mkdir } = await import("node:fs/promises");
const { space, port = 19636, evidence } = pencilOptions;
assert(Number.isInteger(port));
const task = await taskSpace(space);
const page = task.page("p1");
const tool = '[data-art-tool="draw"]';
const palette = 'fieldset[aria-label="Ajustes do lápis"]';
const pen = '[data-map-art-hit-area][aria-label^="Lápis no mapa"]';
const widthField = palette + " select";
const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 9000 });
const radio = (name) => palette + ' input[aria-label="' + name + '"]';
const visited = () => page.evaluate(() => window.mesaRegression.strokeWrites);
const swatch = (key) => radio(key) + " + [data-tabletop-swatch]";
const url = "http://127.0.0.1:" + port + "/tools/benchmarks/mesa-browser/regression.html";
if (evidence) await mkdir(evidence, { recursive: true });

const point = (sel) => page.evaluate(sel => {
  const box = document.querySelector(sel)?.getBoundingClientRect();
  if (!box) throw Error("Missing " + sel);
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (!(document.elementFromPoint(x, y)?.closest(sel))) throw Error("Target covered: " + sel);
  return { x, y };
}, sel);
async function tap(sel) {
  const { x, y } = await point(sel);
  await page.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await page.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}
async function pointer(p, phase, mobile) {
  if (mobile) {
    await page.cdp("Input.dispatchTouchEvent", { type: { start: "touchStart", move: "touchMove", end: "touchEnd" }[phase],
      touchPoints: phase === "end" ? [] : [{ x: p.x, y: p.y }] });
  } else if (phase === "start") {
    await page.mouse.move(p.x, p.y, { label: "Set stroke start" });
    await page.mouse.down();
  } else if (phase === "move") await page.mouse.move(p.x, p.y, { label: "Draw preview on map" });
  else await page.mouse.up();
}
async function draw(mobile, name, expectedBrush) {
  const points = await page.evaluate(sel => {
    for (let y = 170; y < innerHeight - 35; y += 17)
      for (let x = 85; x < innerWidth - 95; x += 13) {
        const candidates = [{ x, y }, { x: x + 28, y: y + 6 }, { x: x + 58, y: y + 4 }];
        if (candidates.every(p => document.elementFromPoint(p.x, p.y)?.matches(sel))) return candidates;
      }
    throw Error("No exposed drawing path");
  }, pen);
  const before = (await visited()).length;
  await pointer(points[0], "start", mobile);
  await pointer(points[1], "move", mobile);
  await pointer(points[2], "move", mobile);
  const preview = "svg[data-map-art-marks] g polyline";
  await page.waitForSelector(preview);
  const painted = await page.evaluate(({ preview, sample }) => {
    const line = document.querySelector(preview);
    const color = getComputedStyle(document.querySelector(sample)).backgroundColor;
    return { attr: line.getAttribute("stroke"), width: Number(line.getAttribute("stroke-width")), computed: getComputedStyle(line).stroke, color };
  }, { preview, sample: swatch(name) });
  assert.equal(painted.attr, expectedBrush?.color ?? null);
  assert.equal(painted.width, expectedBrush?.width ?? 4);
  assert.equal(painted.color, painted.computed);
  assert.equal((await visited()).length, before);
  await pointer(points[2], "end", mobile);
  await wait(n => window.mesaRegression.strokeWrites.length === n, before + 1);
  const saved = (await visited())[before];
  assert.deepEqual(saved.brush, expectedBrush);
  const selector = 'svg[data-map-art-marks]:has([data-art-select-key="stroke:' + saved.id + '"]) > polyline:not([data-art-select-key])';
  await wait(({ selector, expected }) => {
    const value = document.querySelector(selector);
    return !!value && getComputedStyle(value).stroke === expected.computed && Number(value.getAttribute("stroke-width")) === expected.width;
  }, { selector, expected: painted });
  return { color: painted.attr ?? "theme primary", computedColor: painted.computed, width: painted.width };
}

for (const [width, height, isTouch, dark] of [[1440, 900, false, false], [1440, 900, false, true], [390, 844, true, false], [390, 844, true, true], [844, 390, true, true], [500, 400, true, true]]) {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: isTouch });
  await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: isTouch });
  await page.goto(url, { timeout: 25000 });
  await page.cdp("Page.bringToFront", {});
  await page.waitForSelector(tool);
  await page.evaluate(dark => {
    document.documentElement.classList.toggle("dark", dark);
    // The product ships dark-only. Use explicit contrasting tokens for the light-palette fixture.
    if (!dark) {
      const style = document.documentElement.style;
      const light = { background: "#fff", foreground: "#111827", card: "#f8fafc", "card-foreground": "#111827",
        primary: "#172554", "primary-foreground": "#fff", accent: "#e2e8f0", border: "#64748b", ring: "#334155",
        muted: "#e2e8f0", "muted-foreground": "#334155", secondary: "#e2e8f0", "secondary-foreground": "#111827" };
      for (const [token, value] of Object.entries(light)) style.setProperty("--" + token, value);
    }
  }, dark);
  if (isTouch) await tap(tool);
  else await page.click(tool, { label: "Open pencil brush palette" });
  await page.waitForSelector(palette);
  const camera = await page.evaluate(() => [...document.querySelectorAll('[data-tabletop-zone="camera"] button')].every(button => {
    const r = button.getBoundingClientRect();
    return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest("button") === button;
  }));
  assert.equal(camera, true, "palette must leave the camera buttons reachable");
  const trayToggle = await page.evaluate(() => {
    const button = document.querySelector('button[aria-controls="table-pieces-body"]');
    const r = button?.getBoundingClientRect();
    return !!r && r.height > 0 && document.elementFromPoint(r.right - 15, r.y + r.height / 2)?.closest("button") === button;
  });
  assert.equal(trayToggle, true, "palette must leave the pieces tray toggle reachable");
  const layout = await page.evaluate(sel => {
    const controls = [...document.querySelectorAll(sel + " input[type=radio]")];
    const hit = controls.every(c => {
      const rect = c.getBoundingClientRect();
      return rect.width >= 44 && rect.height >= 44 && document.elementFromPoint(rect.x + rect.width/2, rect.y+rect.height/2) === c;
    });
    const panel = document.querySelector(sel).getBoundingClientRect();
    return { count: controls.length, hit, checked: controls.filter(c => c.checked).map(c => c.getAttribute("aria-label")),
      inside: panel.x >= 0 && panel.y >= 0 && panel.right <= innerWidth && panel.bottom <= innerHeight };
  }, palette);
  assert.deepEqual(layout, { count: 7, hit: true, checked: ["Padrão"], inside: true });
  const fallback = await draw(isTouch, "Padrão", undefined);
  await page.selectOption(widthField, { label: "12 px" });
  if (isTouch) {
    await tap(radio("Verde"));
  } else {
    await page.focus(radio("Padrão"));
    await page.keyboard.press("ArrowRight");
    await wait(sel => document.querySelector(sel).checked && document.activeElement.matches(sel), radio("Branco"));
    const indicator = await page.evaluate(sel => getComputedStyle(document.querySelector(sel)).outlineWidth, swatch("Branco"));
    assert.notEqual(indicator, "0px", "keyboard focus outline must distinguish from selection");
    const accent = await point(radio("Azul"));
    await page.mouse.click(accent.x, accent.y, { label: "Choose the blue swatch" });
  }
  const color = isTouch ? ["Verde", "#4ade80"] : ["Azul", "#60a5fa"];
  assert.equal(await page.evaluate(sel => document.querySelector(sel).value, widthField), "12");
  await wait(sel => document.querySelector(sel).checked, radio(color[0]));
  const capture = await draw(isTouch, color[0], { color: color[1], width: 12 });
  if (evidence) await page.screenshot({ path: evidence + "/" + width + "x" + height + "-" + (dark ? "dark" : "light") + ".png" });
  console.log(JSON.stringify({ viewport: width + "x" + height, theme: dark ? "production dark tokens" : "synthetic contrasting light tokens", count: layout.count,
    hitTargets: "44px", cameraControlsReachable: camera, trayToggleReachable: trayToggle, input: isTouch ? "CDP touch" : "keyboard and mouse", fallback, capture }));
}

await page.goto(url + "?role=player");
await page.waitForSelector('[data-map-art-image]');
assert.equal(await page.evaluate(sel => document.querySelector(sel) === null, tool), true);
console.log(JSON.stringify({ player: true, brushPaletteAvailable: false }));
