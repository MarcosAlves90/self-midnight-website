// Two fictional same-origin clients; no production, inference from browser fixture only.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { space, port = 19638, baseline = false, mobileOnly = false, evidence } = layerTimingOptions;
const task = await taskSpace(space);
const actor = task.page("p1"), observer = task.page("p2");
const target = '[data-art-select-key="stroke:ink"]';
const commands = [
  ["forward", "Subir uma camada", 8],
  ["backward", "Descer uma camada", 4],
  ["to-front", "Trazer para frente", 14],
  ["to-back", "Enviar para trás", 2],
];
const wait = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 9500 });
if (evidence) await mkdir(evidence, { recursive: true });

async function configure(page, mobile=false) {
  await page.cdp("Emulation.setDeviceMetricsOverride",{width:mobile?390:1440,height:mobile?844:900,deviceScaleFactor:1,mobile});
  await page.cdp("Emulation.setTouchEmulationEnabled",{enabled:mobile});
}
async function measureRank(page, desired, field) {
  await page.evaluate(({selector, desired, field}) => {
    window.layerTimingTrace ??= {};
    const check = () => {
      const node = document.querySelector(selector)?.closest('[style*="z-index"]');
      if (Number(node?.style.zIndex) !== desired) return false;
      window.layerTimingTrace[field] ??= Date.now();
      return true;
    };
    if (check()) return;
    const changes = new MutationObserver(() => { if (check()) changes.disconnect(); });
    changes.observe(document.querySelector("[data-map-grid]"), { attributes:true, subtree:true, childList:true, attributeFilter:["style"] });
  }, {selector:target, desired, field});
}
const hasRank = (page, rank) => wait(page, ({target,rank}) =>
  Number(document.querySelector(target)?.closest('[style*="z-index"]')?.style.zIndex) === rank, {target,rank});
async function openPair(writablePeer = false) {
  const url = "http://127.0.0.1:" + port + "/tools/benchmarks/mesa-browser/regression.html?layerTiming=1&room=" + randomUUID();
  await Promise.all([actor.goto(url), observer.goto(url + (writablePeer ? "" : "&role=player"))]);
  await Promise.all([hasRank(actor,6), hasRank(observer,6)]);
  return url;
}
async function menu(page, action, mobile=false) {
  await page.cdp("Page.bringToFront",{});
  const hit=await page.evaluate(target=>{
    const line=document.querySelector(target);
    const matrix=line.getScreenCTM();
    for(let i=1;i<line.points.length;i++){
      const a=line.points[i-1],b=line.points[i];
      for(const f of [0.3,0.5,0.7]){
        const p=new DOMPoint(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f).matrixTransform(matrix);
        if(document.elementFromPoint(p.x,p.y)===line) return {x:p.x,y:p.y};
      }
    }
    throw Error("No exposed stroke point");
  },target);
  if(mobile){
    await page.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[hit]});
    await page.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    const trigger='button[aria-label="Opções da marcação"]';
    await page.waitForSelector(trigger);
    await page.focus(trigger);
    await page.keyboard.press("Enter");
  }else await page.mouse.click(hit.x,hit.y,{button:"right",label:"Open drawing context menu"});
  const path=["Mestre","Camadas",action];
  const labels = page => page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map(item =>
    item.querySelector("span.min-w-0")?.textContent.trim()));
  for(const [index,choice] of path.entries()){
    const remaining=path.slice(index);
    await wait(page, names => [...document.querySelectorAll('[role="menuitem"]')].some(item =>
      names.includes(item.querySelector("span.min-w-0")?.textContent.trim())), remaining);
    // Dropdown activation can put focus inside an already open first submenu.
    const labelsSeen=await labels(page);
    if(remaining.slice(1).some(name=>labelsSeen.includes(name))) continue;
    assert.equal(await page.evaluate(name => {
      const item = [...document.querySelectorAll('[role="menuitem"]')].find(item =>
        item.querySelector("span.min-w-0")?.textContent.trim()===name);
      item?.focus();
      return document.activeElement===item;
    }, choice),true,"menu keyboard focus: "+choice);
    if(choice!==action) await page.keyboard.press("ArrowRight");
  }
}
async function submit(page) {
  await page.evaluate(() => {
    window.mesaRegression.hold("write");
    document.addEventListener("keydown", e=>{
      if(e.key==="Enter") window.layerTimingTrace.event=Date.now();
    }, {capture:true,once:true});
  });
  await page.keyboard.press("Enter");
  await wait(page, () => window.mesaRegression.pending("write")===1);
}
const writes = page => page.evaluate(()=>window.mesaRegression.layerWrites);
const trace = page => page.evaluate(()=>window.layerTimingTrace);
await Promise.all([configure(actor), configure(observer)]);
for(const [command, label, rank] of mobileOnly ? [] : commands){
  const url=await openPair();
  await measureRank(actor,rank,"actor");
  await measureRank(observer,rank,"observer");
  await menu(actor,label);
  await submit(actor);
  if(!baseline) await hasRank(actor,rank);
  const before=await trace(actor);
  if(baseline) assert.equal(before.actor,undefined);
  assert.equal((await trace(observer)).observer,undefined,"observer must not paint unpublished order");
  if(evidence && command==="to-back") await actor.screenshot({path:evidence+"/actor-before-commit.png"});
  await actor.evaluate(async()=>{
    const requested=window.mesaRegression.layerWrites[0].requestedAt;
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,500-(Date.now()-requested))));
    window.mesaRegression.release("write");
  });
  await Promise.all([hasRank(actor,rank),hasRank(observer,rank)]);
  const local=await trace(actor),remote=await trace(observer),sent=await writes(actor);
  const after=await writes(observer);
  assert.equal(sent.length,1); assert.equal(after.length,0);
  assert.equal(sent[0].status,200); assert.equal(sent[0].action,command);
  assert.ok(local.event<=sent[0].committedAt);
  assert.ok(sent[0].committedAt<=remote.observer);
  if(!baseline) assert.ok(local.actor<sent[0].committedAt);
  await observer.goto(url+"&role=player");
  await hasRank(observer,rank);
  if(evidence && command==="to-back") await actor.screenshot({path:evidence+"/actor-after-commit.png"});
  console.log(JSON.stringify({ scenario:"layer", variant:baseline?"main":"candidate", command, target:"stroke:ink", rank,
    eventToLocalMs:local.actor-local.event,eventToCommitMs:sent[0].committedAt-local.event,
    commitToObserverMs:remote.observer-sent[0].committedAt, reloaded:true, viewport:"1440x900", input:"CDP mouse + keyboard" }));
}

if(!baseline&&!mobileOnly){
  await openPair(true);
  await measureRank(actor,14,"actor");
  await measureRank(observer,2,"actor");
  await menu(actor,"Trazer para frente");
  await submit(actor);
  await hasRank(actor,14);
  await menu(observer,"Enviar para trás");
  await submit(observer);
  await hasRank(observer,2);
  await actor.evaluate(()=>window.mesaRegression.release("write"));
  await wait(actor,()=>window.mesaRegression.layerWrites[0].status===200);
  await observer.evaluate(()=>window.mesaRegression.release("write"));
  await wait(observer,()=>window.mesaRegression.layerWrites[0].status===409);
  await Promise.all([hasRank(actor,14),hasRank(observer,14)]);
  await observer.waitForSelector('text="A ordem da mesa mudou. Tente novamente."');
  assert.equal((await writes(actor)).length,1);
  assert.equal((await writes(observer)).length,1);
  console.log(JSON.stringify({ scenario:"two synthetic GMs", statuses:[200,409], bothConverged:true,noRetry:true, viewport:"1440x900" }));

  await openPair();
  await measureRank(actor,14,"actor");
  await menu(actor,"Trazer para frente");
  await submit(actor);
  await hasRank(actor,14);
  await actor.evaluate(()=>{
    window.mesaRegression.rejectLayerWriteOnce=true;
    window.mesaRegression.failLayerReadOnce=true;
    window.mesaRegression.release("write");
  });
  const refresh='loc=role:button[name="Tentar novamente"]';
  await actor.waitForSelector(refresh);
  await hasRank(actor,6);
  if(evidence) await actor.screenshot({path:evidence+"/actor-refresh-after-503.png"});
  await actor.click(refresh,{label:"Retry only the layer read"});
  await actor.waitForSelector(refresh,{state:"hidden"});
  await menu(actor,"Trazer para frente");
  assert.equal((await writes(actor)).length,1);
  console.log(JSON.stringify({scenario:"recovery GET returns 503",rollback:true, manualReadRecovered:true, writeAttempts:1, viewport:"1440x900"}));
}

if(!baseline){
  await configure(actor,true);
  await openPair();
  await measureRank(actor,14,"actor");
  await menu(actor,"Trazer para frente",true);
  await submit(actor);
  await hasRank(actor,14);
  assert.equal((await writes(actor))[0].committedAt,undefined);
  if(evidence) await actor.screenshot({path:evidence+"/mobile-before-commit.png"});
  await actor.evaluate(()=>window.mesaRegression.release("write"));
  await hasRank(observer,14);
  assert.equal((await writes(actor)).length,1);
  console.log(JSON.stringify({scenario:"mobile layer menu", touchSelected:true, keyboardOperated:true,actorBeforeCommit:true,observerConverged:true, viewport:"390x844"}));
}
