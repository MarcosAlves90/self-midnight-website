// Local fictional tabletop. Browser hit tests use exposed SVG ink, not a nominal button rectangle.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { space, port = 19637, evidence } = resizeOptions;
const task = await taskSpace(space), page = task.page("p1");
const grip = 'button[aria-label="Redimensionar desenho"]';
const inkPath = '[data-stroke-ink="ink"] > polyline:first-child';
const hitPath = '[data-art-select-key="stroke:ink"]';
const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 8500 });
const url = (shape, width) => "http://127.0.0.1:" + port +
  "/tools/benchmarks/mesa-browser/regression.html?resizeShape=" + shape + "&inkWidth=" + width +
  "&artReload=1&room=" + randomUUID();
const near = (actual, expected, epsilon = 0.14) => assert.ok(Math.abs(actual - expected) <= epsilon,
  "expected " + actual + " within " + epsilon + " of " + expected);
if (evidence) await mkdir(evidence, { recursive: true });
const screenshot = (name) => evidence && page.screenshot({ path: evidence + "/" + name + ".png" });

async function metrics(width, height, mobile) {
  await page.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
}
async function open(shape, width, grouped = false) {
  await page.goto(url(shape, width) + (grouped ? "&groupedResize=1" : ""), { timeout: 26000 });
  await page.cdp("Page.bringToFront", {});
  await page.waitForSelector(hitPath);
}
function measure() {
  return page.evaluate(({ inkPath, hitPath }) => {
    const line = document.querySelector(inkPath);
    const hitLine = document.querySelector(hitPath);
    const matrix = line.getScreenCTM();
    const points = [...line.points].map(pt => new DOMPoint(pt.x, pt.y).matrixTransform(matrix));
    const x = Math.min(...points.map(p => p.x)), y = Math.min(...points.map(p => p.y));
    const spanX = Math.max(...points.map(p => p.x)) - x, spanY = Math.max(...points.map(p => p.y)) - y;
    const ink = Number(line.getAttribute("stroke-width"));
    const hitInk = Number(hitLine.getAttribute("stroke-width"));
    const box = line.ownerSVGElement.getBoundingClientRect();
    let contact, inside = false, outside = false;
    for (const i of points.keys()) {
      if (i === 0) continue;
      const a = points[i-1], b = points[i], dx = b.x-a.x, dy = b.y-a.y, len = Math.hypot(dx,dy);
      if (len < 1) continue;
      for (const f of [0.45, 0.65, 0.25]) {
        const center = { x: a.x + dx*f, y: a.y + dy*f };
        if (document.elementFromPoint(center.x,center.y) !== hitLine) continue;
        contact = center;
        const hitAt = (d, side) => document.elementFromPoint(center.x - dy/len * d * side,center.y + dx/len * d * side) === hitLine;
        inside = hitAt(ink * 0.36, 1) || hitAt(ink * 0.36, -1);
        outside = !hitAt(ink * 0.82, 1) || !hitAt(ink * 0.82, -1);
        if (inside && outside) break;
      }
      if (inside && outside) break;
    }
    return { x, y, spanX, spanY, ink, hitInk, width: box.width, height: box.height, left: box.left, top: box.top,
      contact, inside, outside, cap: getComputedStyle(line).strokeLinecap, join: getComputedStyle(line).strokeLinejoin };
  }, { inkPath, hitPath });
}
function fit(actual) {
  near(actual.left, actual.x - actual.ink / 2);
  near(actual.top, actual.y - actual.ink / 2);
  near(actual.width, actual.spanX + actual.ink);
  near(actual.height, actual.spanY + actual.ink);
  assert.equal(actual.ink, actual.hitInk);
  assert.equal(actual.cap, "round");
  assert.equal(actual.join, "round");
  assert.ok(actual.contact && actual.inside && actual.outside, "ink hit boundaries must agree with rendering");
}
function matchesScale(original, scaled, ratio) {
  near(scaled.x, original.x);
  near(scaled.y, original.y);
  near(scaled.spanX, original.spanX * ratio);
  near(scaled.spanY, original.spanY * ratio);
  near(scaled.ink, original.ink * ratio);
}
async function inkSelect() {
  const m = await measure();
  assert.ok(m.contact);
  await page.mouse.click(m.contact.x, m.contact.y, { label: "Select stroke ink" });
  await page.waitForSelector(grip);
}
async function compareSaved(original, ratio) {
  await wait(() => window.mesaRegression.pending("write") === 1);
  const preview = await measure();
  fit(preview);
  matchesScale(original, preview, ratio);
  await page.evaluate(() => window.mesaRegression.release("write"));
  await wait(expected => Math.abs(window.mesaRegression.artAnchor("stroke","ink").revision - expected) === 0, 1);
  await wait(() => !document.querySelector('button[aria-label="Redimensionar desenho"]')?.disabled);
  const saved = await measure();
  fit(saved);
  matchesScale(original, saved, ratio);
  await page.reload({ timeout: 26000 });
  await page.waitForSelector(hitPath);
  const reloaded = await measure();
  fit(reloaded);
  matchesScale(original, reloaded, ratio);
  return { ink: reloaded.ink, span: [reloaded.spanX, reloaded.spanY] };
}

await metrics(1440, 900, false);
for (const shape of ["horizontal","vertical","diagonal","closed"]) for (const brush of [1,12]) {
  for (const ratio of [0.5,2]) {
    await open(shape, brush);
    const base = await measure();
    fit(base);
    assert.equal(base.ink, brush);
    await inkSelect();
    await page.evaluate(() => window.mesaRegression.hold("write"));
    await page.focus(grip);
    await page.keyboard.press(ratio === 0.5 ? "Shift+ArrowLeft" : "Shift+ArrowRight");
    const saved = await compareSaved(base, ratio);
    if (brush === 12) await screenshot("1440-" + shape + "-" + String(ratio).replace(".", "_") + "x");
    console.log(JSON.stringify({ shape, width: brush, scale: ratio, viewport: "1440x900", keyboard: true, baseInk: base.ink,
      saved, identicalPreviewAfterCommitReload: true, actualHitBoundaries: true }));
  }
}

await open("diagonal",12);
const beforeZoom = await measure();
await page.click('button[aria-label="Aumentar zoom"]', {label:"Zoom the tabletop camera"});
await wait(({sel,x}) => {
  const e = document.querySelector(sel);
  return e && Math.abs(e.ownerSVGElement.getBoundingClientRect().width-x) > 2;
}, {sel: inkPath, x: beforeZoom.width});
const zoomed = await measure();
assert.equal(zoomed.ink, beforeZoom.ink);
assert.ok(zoomed.spanX > beforeZoom.spanX);
await inkSelect();
// Shift-select an exposed stroke: its group outline is the painted ink.
const group = await measure();
await page.keyboard.down("Shift");
try { await page.mouse.click(group.contact.x, group.contact.y, {label:"Select stroke for grouping"}); }
finally { await page.keyboard.up("Shift"); }
await wait(() => !!document.querySelector("[data-group-member-selected]"));
const border = await page.evaluate(() => {
  const r = document.querySelector("[data-group-member-selected]").getBoundingClientRect();
  return { x:r.x,y:r.y,w:r.width,h:r.height };
});
for (const [actual, expected] of [[border.x,group.left],[border.y,group.top],[border.w,group.width],[border.h,group.height]])
  near(actual,expected,0.25);
console.log(JSON.stringify({ cameraZoomKeepsBrushPixels: true, groupOutlineUsesInk: true, viewport:"1440x900" }));

await metrics(390, 844, true);
await open("horizontal",1);
async function approachThinStroke(contact) {
  return page.evaluate(({ p }) => {
    const viewport = document.querySelector("[data-map-viewport]");
    for (const dir of [-1,1]) {
      const x = p.x, y = p.y + dir*15;
      const hit = document.elementFromPoint(x,y);
      if (hit && viewport.contains(hit) && !hit.closest("[data-map-control],[data-art-select-key],button")) return { x,y };
    }
    throw Error("No background adjacent to thin stroke");
  }, { p: contact });
}
async function tap(point) {
  await page.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
  await page.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
}
const thin = await measure();
const emptyApproach = await approachThinStroke(thin.contact);
await page.evaluate(() => {
  window.resizeTouchTargets = [];
  document.addEventListener("pointerdown", event =>
    window.resizeTouchTargets.push(!!event.target.closest('[data-art-select-key="stroke:ink"]')), true);
});
await tap(emptyApproach);
await page.waitForSelector(grip);
const nearOriginal = await page.evaluate(() => ({ count: window.mesaRegression.artWrites.length,
  nativeInkHit: window.resizeTouchTargets[0] }));
assert.equal(nearOriginal.count,0);
assert.equal(nearOriginal.nativeInkHit,false,"native touch must land on empty canvas for this fallback test");
console.log(JSON.stringify({nearbyEmptyTouchSelectsThinStroke:true,nativeInkHit:false,canonicalWrites:0,viewport:"390x844"}));

await open("horizontal",1,true);
const groupedThin = await measure();
const groupButton = '[data-canvas-group="synthetic-group"] button[aria-label^="Grupo 1: 3 peças"]';
await page.waitForSelector(groupButton + '[aria-pressed="false"]');
await tap(groupedThin.contact);
await page.waitForSelector(groupButton + '[aria-pressed="true"]');
const nearbyGroupPoint = await approachThinStroke(groupedThin.contact);
await tap(nearbyGroupPoint); // empty tap clears an already selected group
await page.waitForSelector(groupButton + '[aria-pressed="false"]');
await tap(nearbyGroupPoint); // an unselected group is selected like its directly hit ink
await page.waitForSelector(groupButton + '[aria-pressed="true"]');
assert.equal(await page.evaluate(sel => !!document.querySelector(sel),grip),false);
assert.equal(await page.evaluate(() => window.mesaRegression.artWrites.length),0);
console.log(JSON.stringify({nearbyEmptyTouchAndDirectInkSelectSameSavedGroup:true,individualResizeControls:false,canonicalWrites:0}));

await open("diagonal",12);
const mobile = await measure();
fit(mobile);
await page.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{ x: mobile.contact.x, y: mobile.contact.y }]});
await page.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
await page.waitForSelector(grip);
const handle = await page.evaluate(sel => {
  const rect = document.querySelector(sel).getBoundingClientRect();
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
  if (document.elementFromPoint(x,y)?.closest(sel) === null) throw Error("Resize handle covered");
  return {x,y};
},grip);
await page.evaluate(() => window.mesaRegression.hold("write"));
await page.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[handle]});
await page.cdp("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:handle.x-mobile.spanX/2,y:handle.y-mobile.spanY/2}]});
await page.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
const mobileSaved = await compareSaved(mobile,0.5);
await screenshot("390-diagonal-touch");
console.log(JSON.stringify({shape:"diagonal",width:12,scale:0.5,viewport:"390x844",touch:"CDP",saved:mobileSaved,
  identicalPreviewAfterCommitReload:true,actualHitBoundaries:true}));

await metrics(1440,900,false);
await open("point",12);
const dot = () => page.evaluate(() => {
  const node = document.querySelector('[data-stroke-ink="ink"] circle[data-art-select-key]');
  const r = node.ownerSVGElement.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2;
  return { x,y,width:r.width,height:r.height,radius:Number(node.getAttribute("r")),
    hit:document.elementFromPoint(x,y) === node, clear:document.elementFromPoint(x+r.width*0.75,y) !== node };
});
const beforeDot=await dot();
assert.equal(beforeDot.hit && beforeDot.clear,true);
near(beforeDot.width,beforeDot.height);
await page.mouse.click(beforeDot.x,beforeDot.y,{label:"Select round point stroke"});
await page.waitForSelector(grip);
await page.focus(grip);
await page.keyboard.press("Shift+ArrowRight");
await wait(() => window.mesaRegression.artAnchor("stroke","ink").revision===1);
const afterDot=await dot();
near(afterDot.width,beforeDot.width*2); near(afterDot.radius,beforeDot.radius*2);
near(afterDot.x,beforeDot.x); near(afterDot.y,beforeDot.y);
assert.equal(afterDot.hit && afterDot.clear,true);
console.log(JSON.stringify({degeneratePointHasRoundInk:true,sameAnchor:true,hitMatches:true,scale:2,viewport:"1440x900"}));

await open("horizontal",12);
const image = '[data-map-art-image]';
const imgGrip = 'button[aria-label="Redimensionar imagem"]';
const imageRatio = () => page.evaluate(sel => {
  const r = document.querySelector(sel).getBoundingClientRect();
  return {w:r.width,h:r.height};
},image);
const beforeImage = await imageRatio();
const start = await page.evaluate(sel => {
  const r = document.querySelector(sel).getBoundingClientRect();
  const x=r.left+r.width*0.7, y=r.top+r.height*0.25;
  return {x,y};
}, image);
await page.mouse.click(start.x,start.y,{label:"Select the map image"});
await page.waitForSelector(imgGrip);
await page.focus(imgGrip);
await page.keyboard.press("Shift+ArrowRight");
await wait(() => window.mesaRegression.artWrites.length === 1);
const afterImage = await imageRatio();
near(afterImage.w/afterImage.h,beforeImage.w/beforeImage.h,0.002);
assert.ok(afterImage.w > beforeImage.w);
console.log(JSON.stringify({imageResizeUnchanged:true,viewport:"1440x900"}));
