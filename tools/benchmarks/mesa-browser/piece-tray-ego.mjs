// Local synthetic tray regression; caller selects the disposable Ego space.
const { strict: assert } = await import("node:assert");
const { mkdir } = await import("node:fs/promises");
const { space, actor = "p1", port, evidence } = pieceTrayOptions;
const task = await taskSpace(space), p = task.page(actor);
assert.equal((await task.tabs()).find(tab => tab.label === actor)?.openedBy, "agent");
if (evidence) await mkdir(evidence, { recursive: true });
const tray = '[data-tabletop-zone="pieces"]', nav = tray + ' [data-piece-categories]';
const body = tray + ' [data-piece-content]', toggle = tray + ' button[aria-label="Peças da mesa"]';
const wait = (fn, arg) => p.waitForFunction(fn, arg, { timeout: 16000 });
const screenshot = (name) => evidence && p.screenshot({ path: evidence + "/" + name + ".png" });
const mode = (value) => wait((v) => document.querySelector('[data-tabletop-zone="pieces"]')?.dataset.trayMode === v, value);
const placement = '[data-map-viewport="true"]';
const locate = (selector) => p.evaluate(s => {
  const b = document.querySelector(s).getBoundingClientRect();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}, selector);
const pressTouch = async (where) => {
  await p.cdp("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [where] });
  await p.cdp("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};
const metrics = () => p.evaluate(({ tray, nav, body }) => {
  const section = document.querySelector(tray), bar = document.querySelector(nav), scroll = document.querySelector(body);
  const all = [...section.querySelectorAll("[data-piece-categories] button")]
    .map(el => ({ label: el.getAttribute("aria-label"), rect: el.getBoundingClientRect().toJSON() }));
  return { bounds: section.getBoundingClientRect().toJSON(), nav: bar?.getBoundingClientRect().toJSON(),
    catalog: { top: scroll.scrollTop, height: scroll.clientHeight, scrollHeight: scroll.scrollHeight },
    navFits: all.every(({rect:r})=>r.width>=44 && r.height>=44 && r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight) };
}, { tray, nav, body });
const category = (name) => nav + ' button[aria-label="' + name + '"]';
const first = '[aria-label^="Posicionar Aventurante"]';
const roster = '[aria-label="Disponíveis"]';
const fresh = (width, height, mobile) => p.cdp("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor: 1 })
  .then(() => p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile }));
const url = () => "http://127.0.0.1:" + port + "/tools/benchmarks/mesa-browser/regression.html?trayLibrary=1&room=" + crypto.randomUUID();
for (const [width, height] of [[1440,900],[820,1180],[390,844],[320,700],[844,390]]) {
  const mobile = width !== 1440;
  await fresh(width,height,mobile);
  await p.goto(url(), { timeout: 65000 });
  await p.cdp("Page.bringToFront", {});
  await p.waitForSelector(nav);
  await mode("compact");
  const compact = await metrics();
  assert.equal(compact.navFits,true);
  await screenshot(width+"-compact");
  if (mobile) await pressTouch(await locate(category("Personagens")));
  else await p.click(category("Personagens"));
  await mode("expanded");
  await p.waitForSelector(first);
  const expanded = await metrics();
  assert.equal(expanded.navFits,true);
  assert.ok(expanded.catalog.scrollHeight > expanded.catalog.height);
  const cols = await p.evaluate(r => getComputedStyle(document.querySelector(r + " ul")).gridTemplateColumns.split(" ").length, roster);
  assert.equal(cols, expanded.bounds.width >= 354 ? 2 : 1);
  await screenshot(width+"-characters");
  await p.evaluate(s=>{document.querySelector(s).scrollTop=132;},body);
  await wait(s=>document.querySelector(s).scrollTop>=120,body);
  const scrolled = await metrics();
  assert.equal(scrolled.nav.y,expanded.nav.y);
  await p.click(toggle);
  await mode("closed");
  assert.equal(await p.evaluate(s=>!!document.querySelector(s),nav),false);
  const closed=await metrics();
  assert.ok(closed.bounds.width>=44 && closed.bounds.width<=175);
  const closedHit=await p.evaluate(s=>{
    const el=document.querySelector(s), b=el.getBoundingClientRect(), box=el.closest('[data-tray-mode]').getBoundingClientRect();
    return box.left<=b.left && box.right>=b.right && el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
  },toggle);
  assert.equal(closedHit,true);
  await screenshot(width+"-closed");
  await p.click(toggle);
  await p.click(toggle);
  await mode("expanded");
  await wait(s=>document.querySelector(s).scrollTop>=120,body);
  const reads = await p.evaluate(()=>window.mesaRegression.libraryReads);
  assert.equal(reads.length,1);
  console.log(JSON.stringify({scenario:"size-and-navigation",width,height,compactHeight:compact.bounds.height,expandedHeight:expanded.bounds.height,closedWidth:closed.bounds.width,columns:cols,navFixed:true,scrollRestored:true,reads:reads.length}));
}

await fresh(1440,900,false);
await p.goto(url(), { timeout: 65000 });
await p.cdp("Page.bringToFront", {});
await p.click(category("Objetos"));
await p.waitForSelector('loc=role:button[name="Criar objeto"]');
await p.waitForSelector('loc=role:button[name="Caixa fictícia"]');
await screenshot("1440-objects");
await p.click(category("Montarias"));
await p.waitForSelector('loc=role:button[name="Criar montaria simples"]');
await screenshot("1440-mounts-simple");
await p.click('loc=role:button[name="Fichas"]');
await p.waitForSelector(first);
assert.equal(await p.evaluate(() => document.body.innerText.includes("sem vincular um cavaleiro")),true);
await screenshot("1440-mounts-sheets");
await p.click(category("Anotações"));
for (const color of ["Amarelo","Rosa","Azul","Verde"])
  await p.waitForSelector('loc=role:button[name="'+color+'"]');
await screenshot("1440-notes");
await p.click('loc=role:button[name="Rosa"]');
await mode("closed");
await p.waitForSelector(tray + ' button[type="button"]:not([aria-label="Peças da mesa"])');
await p.keyboard.press("Escape");
await wait(s=>document.activeElement?.matches(s),toggle);
assert.equal((await p.evaluate(()=>window.mesaRegression.libraryPlacements)).length,0);
console.log(JSON.stringify({scenario:"categories-and-note-cancel",objects:true,mountTabs:true,noteSwatches:4,restoredFocus:true}));

await p.click(toggle);
await p.click(category("Personagens"));
await p.waitForSelector(first);
await p.focus(first);
await p.keyboard.press("Enter");
await mode("closed");
assert.equal(await p.evaluate(s=>document.activeElement?.matches(s),placement),true);
await p.keyboard.press("ArrowRight");
await p.keyboard.press("ArrowDown");
await p.keyboard.press("ArrowDown");
await p.keyboard.press("Enter");
await wait(() => window.mesaRegression.libraryPlacements.length === 1);
const keyboardPiece = (await p.evaluate(()=>window.mesaRegression.libraryPlacements))[0];
assert.equal(keyboardPiece.id,"characters-sheet-0");
await p.reload();
await p.waitForSelector('[data-encounter-participant-id="characters-sheet-0"]');
await p.click(category("Personagens"));
const second = '[aria-label^="Posicionar Ficha fictícia 01"]';
await p.waitForSelector(second);
const start = await locate(second);
const destination={ x:1030,y:300 };
await p.evaluate(mime=>{
  window.fixtureNativeDrag=[];
  for(const type of ["dragstart","drop","dragend"])
    document.addEventListener(type,event=>{
      window.fixtureNativeDrag.push({ type, payload:event.dataTransfer?.getData(mime)??"", trusted:event.isTrusted });
    },{once:true});
},"application/x-midnight-table-piece");
await p.cdp("Input.dispatchMouseEvent",{type:"mouseMoved",x:start.x,y:start.y});
await p.cdp("Input.dispatchMouseEvent",{type:"mousePressed",x:start.x,y:start.y,button:"left",buttons:1,clickCount:1});
for (const [x,y] of [[start.x+4,start.y-2],[start.x+15,start.y-12],[destination.x,destination.y]])
  await p.cdp("Input.dispatchMouseEvent",{type:"mouseMoved",x,y,button:"left",buttons:1});
await wait(() => document.querySelector('[data-tabletop-zone="pieces"]')?.dataset.pieceDragging === "true");
let dragMode=await metrics();
assert.ok(dragMode.bounds.height<55);
await p.cdp("Input.dispatchMouseEvent",{type:"mouseMoved",x:destination.x+4,y:destination.y+4,button:"left",buttons:1});
await p.cdp("Input.dispatchMouseEvent",{type:"mouseReleased",x:destination.x+4,y:destination.y+4,button:"left",buttons:0,clickCount:1});
await wait(() => window.mesaRegression.libraryPlacements.length === 1);
const native = await p.evaluate(()=>window.fixtureNativeDrag);
assert.ok(native.some(e=>e.type==="dragstart"&&e.trusted&&e.payload.endsWith("|characters-sheet-1")));
assert.ok(native.some(e=>e.type==="drop"&&e.trusted));
await p.waitForSelector('[data-encounter-participant-id="characters-sheet-1"]');
await wait(s => document.querySelector(s)?.dataset.trayMode === "closed" &&
  !document.querySelector(s)?.dataset.pieceDragging, tray);
await p.waitForSelector(toggle);
await p.reload();
await p.waitForSelector('[data-encounter-participant-id="characters-sheet-1"]');
console.log(JSON.stringify({scenario:"keyboard-and-native-drop", keyboardPersistedAfterReload:true,native,dragTrayHeight:dragMode.bounds.height,dropPersistedAfterReload:true,trayRecoveredBeforeReload:true}));

await fresh(390,844,true);
await p.goto(url(),{timeout:65000});
await p.cdp("Page.bringToFront",{});
await wait(()=>innerWidth===390&&innerHeight===844&&window.mesaRegression?.layerReads>0);
await p.waitForSelector(nav);
const hittable = async (selector) => {
  await wait(s=>{
    const target=document.querySelector(s);
    const b=target?.getBoundingClientRect();
    return !!b && target.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
  },selector);
  return locate(selector);
};
await pressTouch(await hittable(category("Personagens")));
await mode("expanded");
await p.waitForSelector(first);
await pressTouch(await hittable(first));
await mode("closed");
assert.equal(await p.evaluate(s=>document.querySelector(s)?.dataset.piecePlacing,tray),"true");
const free = await p.evaluate(s=>{
  const v=document.querySelector(s);
  for (let x=255; x>105; x-=12) for(let y=565;y>260;y-=12) {
    const hit=document.elementFromPoint(x,y);
    if (hit?.matches('[data-map-grid],[data-map-viewport]') && hit.closest(s)===v) return {x,y};
  }
  throw Error("No free map point");
},placement);
await pressTouch(free);
await wait(() => window.mesaRegression.libraryPlacements.length === 1);
await p.waitForSelector('[data-encounter-participant-id="characters-sheet-0"]');
console.log(JSON.stringify({scenario:"phone-touch-place",writes:1,touchSimulation:true}));
