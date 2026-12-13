// Opt-in Ego regression fixture; never connects to the deployed tabletop.
const { strict: assert } = await import("node:assert");
const { mkdir } = await import("node:fs/promises");
const { space, port = 19634, evidence } = directOptions;
assert(Number.isInteger(space) && Number.isInteger(port) && port > 1024 && port < 65536);
const page = (await taskSpace(space)).page("p1");
const root = "http://127.0.0.1:" + port + "/tools/benchmarks/mesa-browser/regression.html";
const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 5500 });
if (evidence) await mkdir(evidence, { recursive: true });

let touchId = 10;
async function press(p, mobile) {
  touchId++;
  if (mobile) return page.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y, id: touchId }] });
  await page.mouse.move(p.x, p.y, { label: "Point to artwork surface" });
  await page.mouse.down();
}
async function move(p, mobile) {
  if (mobile) return page.cdp("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: p.x, y: p.y, id: touchId }] });
  await page.mouse.move(p.x, p.y, { label: "Drag artwork without handle" });
}
async function release(mobile) {
  if (mobile) return page.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.mouse.up();
}
const art = [
  ["image", "parchment", "[data-map-art-image]"],
  ["stroke", "ink", "svg[data-map-art-marks]"],
  ["text", "caption", '[data-map-text-label="caption"]'],
];

for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true]]) {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
  for (const [kind, id, paint] of art) {
    const room = crypto.randomUUID();
    await page.goto(root + "?artReload=1&room=" + room);
    await page.cdp("Page.bringToFront", {});
    const body = '[data-art-select-key="' + kind + ":" + id + '"]';
    const handle = '[data-map-art-id="' + id + '"] button[aria-label^="Selecionar e mover"]';
    await wait(sel => document.querySelector(sel)?.classList.contains("cursor-grab"), body);
    await page.waitForSelector(paint);
    const choice = await page.evaluate(({ body, paint, kind, mobile }) => {
      const node = document.querySelector(body);
      const artBounds = document.querySelector("[data-map-art-image]").getBoundingClientRect();
      const bounds = node.getBoundingClientRect();
      const rendered = document.querySelector(paint);
      const origin = Number.parseFloat(rendered.style.left);
      const viewport = document.querySelector("[data-map-viewport]");
      const touchTargets=mobile?[...viewport.querySelectorAll(
        '[data-encounter-token="true"],[data-scene-marker-surface],[data-remote-vehicle-id]')].map(el=>el.getBoundingClientRect()):[];
      const yOf = bounds.y + bounds.height / 2;
      const xOf = bounds.x + bounds.width / 2;
      let best;
      for (let y = Math.max(2, bounds.top - 2); y < Math.min(innerHeight - 2, bounds.bottom + 2); y += 1) {
        for (let x = Math.max(2, bounds.left); x < Math.min(innerWidth - 2, bounds.right); x += 2) {
          const el = document.elementFromPoint(x, y);
          if (el !== node && !node.contains(el)) continue;
          // CDP touch uses Chromium's touch-target adjustment, not the mouse
          // hit alone; stay clear of nearby token and marker targets.
          if(touchTargets.some(b=>x>=b.left-16&&x<=b.right+16&&y>=b.top-16&&y<=b.bottom+16))continue;
          const dx = mobile ? (x > innerWidth * 0.63 ? -48 : 48) : 80;
          const dy = mobile ? 15 : 22;
          const end = document.elementFromPoint(x + dx, y + dy);
          if (!end || !viewport.contains(end) || end.closest("[data-map-control]")) continue;
          const crossesImage = kind === "stroke" && x > artBounds.left && x < artBounds.right &&
            y > artBounds.top && y < artBounds.bottom;
          const distance = Math.hypot(x - xOf, y - yOf) - (crossesImage ? 150 : 0);
          if (!best || best.distance > distance) best = { x, y, dx, dy, origin, distance, crossesImage };
        }
      }
      if (!best) throw new Error("No exposed artwork drag path for " + kind);
      return best;
    }, { body, paint, kind, mobile });
    if (kind === "stroke") assert(choice.crossesImage, "fixture should exercise the foreground stroke over image");
    assert(await page.evaluate(sel => document.querySelector(sel).classList.contains("sr-only"), handle),
      "artwork must start unselected");
    await page.evaluate(() => {
      window.mesaRegression.hold("write");
      window.directInput=[];
      for(const type of ["pointerdown","pointerup","pointercancel"]){
        document.addEventListener(type,event=>window.directInput.push([type,event.clientX,event.clientY,event.target?.getAttribute("data-art-select-key"),event.target?.closest("[data-scene-marker-id]")?.dataset.sceneMarkerId,event.target?.closest("[data-encounter-participant-id]")?.dataset.encounterParticipantId]),true);
      }
    });
    await press(choice, mobile);
    await move({ x: choice.x + choice.dx, y: choice.y + choice.dy }, mobile);
    await release(mobile);
    await wait(() => window.mesaRegression.pending("write") === 1);
    const pending = await page.evaluate(({ paint, id, kind }) => ({
      left: Number.parseFloat(document.querySelector(paint).style.left),
      persisted: window.mesaRegression.artAnchor(kind, id).revision,
      writes: window.mesaRegression.artWrites, boardWrites:window.mesaRegression.writes, input:window.directInput,
    }), { paint, kind, id });
    assert.equal(pending.persisted, 0);
    assert.equal(pending.writes.length, 1,JSON.stringify({kind,width,choice,pending}));
    assert.equal(pending.writes[0].target, kind + ":" + id, "writes only the foreground piece");
    assert(Math.abs(pending.left - choice.origin - choice.dx) < 2, "moving body must preserve grab offset");
    if (evidence) await page.screenshot({ path: evidence + "/" + width + "-" + kind + "-direct.png" });
    await page.evaluate(() => window.mesaRegression.release("write"));
    await wait(({ id, kind }) => window.mesaRegression.artAnchor(kind, id).revision === 1, { id, kind });
    await page.reload();
    await wait(({ paint, wanted }) => Math.abs(Number.parseFloat(document.querySelector(paint)?.style.left) - wanted) < 2,
      { paint, wanted: choice.origin + choice.dx });
    await page.evaluate(room => {
      for (const name of ["image", "drawing", "text"]) localStorage.removeItem("mesa-regression-art:" + room + ":" + name);
    }, room);
    console.log(JSON.stringify({ viewport: width + "x" + height, input: mobile ? "CDP touch emulation" : "native mouse",
      synthetic: true, kind, foregroundOverlap: choice.crossesImage, delta: pending.left - choice.origin,
      committedWrites: pending.writes.length, reload: true }));
  }
}
