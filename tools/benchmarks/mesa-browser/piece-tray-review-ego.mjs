// Runs the four review edge cases against the same synthetic transport.
const { strict: assert } = await import("node:assert");
const { mkdir } = await import("node:fs/promises");
const { space, actor = "p1", port, evidence, original = false } = trayReviewOptions;
const task = await taskSpace(space), p = task.page(actor);
assert.equal((await task.tabs()).find(tab => tab.label === actor)?.openedBy,"agent");
if (evidence) await mkdir(evidence,{recursive:true});
const shot = name => evidence && p.screenshot({path:evidence+"/"+name+".png"});
const wait = (fn,args) => p.waitForFunction(fn,args,{timeout:16000});
const section = '[data-tabletop-zone="pieces"]', body = '[data-piece-content]';
const tab = name => section+' button[title="'+name+'"]';
const segment = name => 'loc=role:button[name="'+name+'"]';
const field = '[aria-label="Buscar peças"]', row = 'button[aria-label^="Posicionar Ficha fictícia 29"]';
const url = () => "http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?trayLibrary=1&room="+crypto.randomUUID();
const open = async () => {
  await p.cdp("Emulation.setDeviceMetricsOverride",{width:1440,height:900,mobile:false,deviceScaleFactor:1});
  await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:false});
  await p.goto(url(),{timeout:65000});
  await p.cdp("Page.bringToFront",{});
  await p.waitForSelector(tab("Personagens"));
};
const raw = s => p.evaluate(x=>!!document.querySelector(x),s);
await open();
await p.click(tab("Personagens"));
await p.waitForSelector(field);
await p.fill(field,"aventurante");
await p.click(tab("Objetos"));
const objectFound = await raw('button[aria-label="Posicionar Parede manual"]');
assert.equal(objectFound,!original);
await p.click(tab("Montarias"));
await p.click(segment("Fichas"));
await p.waitForSelector(field);
await p.fill(field,"aventurante");
await p.click(segment("Simples"));
await p.waitForSelector(segment("Montaria fictícia"));
console.log(JSON.stringify({scenario:"catalog-filter-scope",objectFound,simpleAssetStillAvailable:true}));

for(const mounts of [false,true]){
  await open();
  await p.click(tab(mounts?"Montarias":"Personagens"));
  if(mounts) await p.click(segment("Fichas"));
  await p.waitForSelector(segment("Carregar mais fichas"));
  await p.click(segment("Carregar mais fichas"));
  await p.waitForSelector(row);
  const before = await p.evaluate(sel=>{
    const body=document.querySelector(sel);
    body.scrollTop=body.scrollHeight;
    return body.scrollTop;
  },body);
  await wait(sel=>document.querySelector(sel)?.scrollTop>400,body);
  await p.click(mounts?segment("Simples"):tab("Objetos"));
  await p.click(mounts?segment("Fichas"):tab("Personagens"));
  if (!original) {
    await p.waitForSelector(row);
    await wait(({body,before})=>Math.abs(document.querySelector(body)?.scrollTop-before)<=1,{body,before});
  } else {
    await p.waitForSelector(segment("Carregar mais fichas"));
    assert.equal(await raw(row),false);
  }
  const after = await p.evaluate(sel=>document.querySelector(sel).scrollTop,body);
  const reads=await p.evaluate(()=>window.mesaRegression.libraryReads);
  assert.equal(reads.filter(r=>r.cursor==="page-2").length,original?1:2);
  console.log(JSON.stringify({scenario:"revisit-paginated-catalog",mounts,before,after,reads,restoredDeepRow:!original}));
}

await open();
await p.click(tab("Personagens"));
const source = 'button[aria-label^="Posicionar Aventurante"]';
await p.waitForSelector(source);
const from = await p.evaluate(s=>{
  const r=document.querySelector(s).getBoundingClientRect();
  return {x:r.x+r.width/2,y:r.y+r.height/2};
},source);
await p.evaluate(()=>{window.mesaRegression.hold("write");window.mesaRegression.failWrite=true});
await p.cdp("Input.dispatchMouseEvent",{type:"mouseMoved",x:from.x,y:from.y});
await p.cdp("Input.dispatchMouseEvent",{type:"mousePressed",x:from.x,y:from.y,button:"left",buttons:1,clickCount:1});
for(const [x,y] of [[from.x+12,from.y-10],[998,335],[1028,308]])
  await p.cdp("Input.dispatchMouseEvent",{type:"mouseMoved",x,y,button:"left",buttons:1});
await wait(s=>document.querySelector(s)?.dataset.pieceDragging==="true",section);
await p.cdp("Input.dispatchMouseEvent",{type:"mouseReleased",x:1028,y:308,button:"left",buttons:0,clickCount:1});
await wait(()=>window.mesaRegression.pending("write")===1);
const visiblePending = await p.evaluate(s=>{
  const status=document.querySelector(s+' [role="status"]');
  const r=status?.getBoundingClientRect();
  return status?.textContent.includes("Posicionando peça")&&!status.classList.contains("sr-only")&&r.width>=44&&r.height>=12;
},section);
assert.equal(visiblePending,!original);
await shot(original?"native-pending-before":"native-pending-after");
await p.evaluate(()=>window.mesaRegression.release("write"));
await wait(s=>document.querySelector(s+' [role="alert"]')?.textContent.includes("recusada"),section);
assert.equal(await p.evaluate(()=>window.mesaRegression.libraryPlacements.length),0);
assert.equal(await p.evaluate(s=>!document.querySelector(s)?.dataset.pieceDragging,section),true);
await shot("native-rejected");
console.log(JSON.stringify({scenario:"delayed-native-drop",visiblePending,rejectedWithoutCommit:true}));
