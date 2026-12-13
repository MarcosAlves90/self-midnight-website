// Real canvas, menu and dialog in two fictional Ego tabs; no production session.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { space, port = 19640, evidence } = layerPanelOptions;
const task = await taskSpace(space), actor=task.page("p1"), peer=task.page("p2");
const trigger='[data-art-tool="layers"]';
const panel='[data-tabletop-layers-panel]';
const far='[data-map-text-label="distant-label"]';
const hitStroke='[data-art-select-key="stroke:ink"]';
const names=[
  ['[data-encounter-participant-id="created-object"]',"Barreira visível"],
  [far,"Texto distante"],
  ['[data-remote-vehicle-id="lead"]',"Veículo remoto 1"],
  ['[data-encounter-participant-id="lead"]',"Máscara visível"],
  ['[data-encounter-participant-id="group-a"]',"Eco duplicado (1)"],
  ['[data-encounter-participant-id="group-b"]',"Eco duplicado (2)"],
  ['[data-scene-marker-id="note"]',"Synthetic note"],
  ['[data-stroke-ink="ink"]',"Desenho 1"],
  ['[data-map-text-label="caption"]',"Synthetic caption"],
  ['[data-map-art-image]',"Imagem 1"],
];
const wait=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:9500});
const fresh=()=>"http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?layerList=1&room="+randomUUID();
if(evidence) await mkdir(evidence,{recursive:true});
async function photo(p,name){if(evidence) await p.screenshot({path:evidence+"/"+name+".png"});}
async function metrics(p,width,height,touch){
  await p.cdp("Emulation.setDeviceMetricsOverride",{width,height,mobile:touch,deviceScaleFactor:1});
  await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:touch});
}
const rows=p=>p.evaluate(sel=>[...document.querySelectorAll(sel+" ol li button")].map(button=>button.querySelector("span.grid").lastElementChild.textContent),panel);
const ranks=p=>p.evaluate(names=>names.map(([selector,name])=>{
  const surface=document.querySelector(selector);
  if(!surface)throw Error("Missing "+selector);
  return [name,Number(surface.closest('[style*="z-index"]')?.style.zIndex)];
}).sort((a,b)=>b[1]-a[1]),names);
const reads=p=>p.evaluate(()=>window.mesaRegression.layerReads);
const writes=p=>p.evaluate(()=>({ moves:window.mesaRegression.writes.length, layers:window.mesaRegression.layerWrites.length,
  art:window.mesaRegression.artWrites.length }));
async function hit(p,selector){
  return p.evaluate(sel=>{
    const e=document.querySelector(sel),r=e?.getBoundingClientRect();
    if(!r)throw Error("Missing "+sel);
    const x=r.x+r.width/2,y=r.y+r.height/2;
    if(!e.contains(document.elementFromPoint(x,y)))throw Error("Covered "+sel+" at "+x+","+y);
    return {x,y};
  },selector);
}
async function tap(p,selector){
  const point=await hit(p,selector);
  await p.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
  await p.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
}
async function open(p,touch=false){
  await p.cdp("Page.bringToFront",{});
  await p.waitForSelector(trigger);
  if(touch)await tap(p,trigger);
  else { await p.focus(trigger); await p.keyboard.press("Enter"); }
  await p.waitForSelector(panel+" ol");
}
async function verify(p){
  const actual=await rows(p), order=await ranks(p);
  assert.equal(actual.length,names.length);
  assert.equal(new Set(actual).size,names.length);
  assert.equal(new Set(order.map(([,rank])=>rank)).size,names.length);
  assert.ok(order.every(([,rank])=>rank>0));
  for(let i=0;i<order.length;i++)assert.ok(actual[i].startsWith(order[i][0]),"rank "+i+": "+actual[i]+" vs "+order[i][0]);
  const dialog=await p.evaluate(sel=>document.querySelector(sel).textContent,panel);
  assert.doesNotMatch(dialog,/Original (Hidden Driver|Private Rover)|Unplaced Source Record|unplaced-private-item|distant-label/);
  assert.equal(Array.from(actual.find(name=>name.startsWith("Texto distante"))).length,48);
  return actual;
}
async function escape(p){
  await p.keyboard.press("Escape");
  await p.waitForSelector(panel,{state:"hidden"});
}
const url=fresh();
await metrics(actor,1440,900,false);
await metrics(peer,1440,900,false);
await actor.goto(url);
await peer.goto(url+"&role=player");
await wait(actor,()=>window.mesaRegression?.layerReads>0);
const initialRead=await reads(actor);
const originalZoom=await actor.evaluate(()=>document.querySelector('[data-map-grid-lines]').style.backgroundSize);
const isFarVisible=()=>actor.evaluate(sel=>{
  const a=document.querySelector(sel).getBoundingClientRect(),b=document.querySelector("[data-map-viewport]").getBoundingClientRect();
  return a.right>b.left && a.left<b.right && a.bottom>b.top && a.top<b.bottom;
},far);
assert.equal(await isFarVisible(),false);
await open(actor);
const initial=await verify(actor);
assert.equal(await reads(actor),initialRead);
await photo(actor,"1440-gm-layers");
const keys=await actor.evaluate(sel=>{
  const rows=[...document.querySelectorAll(sel+" ol li button")];
  rows[0].focus();
  return rows.length;
},panel);
assert.equal(keys,10);
await actor.keyboard.press("ArrowDown");
assert.match(await actor.evaluate(()=>document.activeElement.textContent),/Texto distante/);
await actor.keyboard.press("End");
assert.equal(await actor.evaluate(()=>document.activeElement.textContent),"Imagem 1");
await escape(actor);
await wait(actor,sel=>document.activeElement?.matches(sel),trigger);

await open(actor);
await actor.evaluate(sel=>[...document.querySelectorAll(sel+" ol li button")].find(b=>b.textContent.includes("Texto distante")).focus(),panel);
await actor.keyboard.press("Enter");
await actor.waitForSelector(panel,{state:"hidden"});
await wait(actor,sel=>{
  const a=document.querySelector(sel)?.getBoundingClientRect(),b=document.querySelector("[data-map-viewport]").getBoundingClientRect();
  return a && a.right>b.left && a.left<b.right && a.bottom>b.top && a.top<b.bottom;
},far);
assert.equal(await actor.evaluate(()=>document.querySelector('[data-map-grid-lines]').style.backgroundSize),originalZoom);
await wait(actor,()=>document.activeElement?.closest("[data-map-viewport]")!==null);
const center=await actor.evaluate(()=>{
  const a=document.querySelector("[data-layer-located]").getBoundingClientRect();
  const b=document.querySelector("[data-map-viewport]").getBoundingClientRect();
  return Math.hypot(a.x+a.width/2-(b.x+b.width/2),a.y+a.height/2-(b.y+b.height/2));
});
assert.ok(center<2,"locate centers the existing camera viewport without zooming");
assert.deepEqual(await writes(actor),{ moves:0,layers:0,art:0 });
await photo(actor,"1440-located-distant-object");
console.log(JSON.stringify({scenario:"desktop ordered layers", rows:initial, matchesPaint:true, noExtraFetch:true,
  maskedAndUnplacedExcluded:true, keyboard:true, offscreenLocatedWithoutZoomOrWrites:true, centerErrorPx:center, focusInsideMap:true}));

await actor.goto(url);
await actor.cdp("Page.bringToFront",{});
await actor.waitForSelector(hitStroke);
const point=await actor.evaluate(sel=>{
  const line=document.querySelector(sel),matrix=line.getScreenCTM();
  for(let i=1;i<line.points.length;i++)for(const ratio of [0.2,0.4,0.6,0.8]){
    const a=line.points[i-1],b=line.points[i],p=new DOMPoint(a.x+(b.x-a.x)*ratio,a.y+(b.y-a.y)*ratio).matrixTransform(matrix);
    if(document.elementFromPoint(p.x,p.y)===line)return {x:p.x,y:p.y};
  }
  throw Error("No exposed point");
},hitStroke);
await actor.mouse.click(point.x,point.y,{button:"right",label:"Open drawing context menu"});
for(const choice of ["Mestre","Camadas","Trazer para frente"]){
  await wait(actor,name=>[...document.querySelectorAll('[role="menuitem"]')].some(e=>e.querySelector("span.min-w-0")?.textContent.trim()===name),choice);
  await actor.evaluate(name=>[...document.querySelectorAll('[role="menuitem"]')].find(e=>e.querySelector("span.min-w-0")?.textContent.trim()===name).focus(),choice);
  if(choice!=="Trazer para frente")await actor.keyboard.press("ArrowRight");
}
await actor.evaluate(()=>window.mesaRegression.hold("write"));
await actor.keyboard.press("Enter");
await wait(actor,()=>window.mesaRegression.pending("write")===1);
await open(actor);
const optimistic=await verify(actor);
assert.equal(optimistic[0],"Desenho 1");
assert.deepEqual([...optimistic].sort(),[...initial].sort());
await open(peer);
assert.deepEqual(await verify(peer),initial);
await actor.evaluate(()=>window.mesaRegression.release("write"));
await wait(peer,sel=>document.querySelector(sel+" ol button")?.textContent==="Desenho 1",panel);
assert.deepEqual(await verify(peer),optimistic);
await peer.goto(url+"&role=player");
await open(peer);
assert.deepEqual(await verify(peer),optimistic);
assert.equal(await actor.evaluate(()=>window.mesaRegression.layerWrites[0].status),200);
assert.deepEqual(await writes(peer),{moves:0,layers:0,art:0});
console.log(JSON.stringify({scenario:"optimistic layer list", sharedPaintDuringHold:true, unchangedLabels:true,
  delegateAfterCommit:true, reloaded:true, canonicalWrites:1, observerWrites:0}));

for(const [width,height,who] of [[390,844,"player"],[500,400,"gm"],[320,568,"player"]]){
  const url=fresh()+(who==="player"?"&role=player":"");
  await metrics(actor,width,height,true);
  await actor.goto(url);
  await open(actor,true);
  await verify(actor);
  const layout=await actor.evaluate(({panel,width,height,who})=>{
    const dialog=document.querySelector(panel),r=dialog.getBoundingClientRect(), body=dialog.querySelector(".overflow-auto"),close=dialog.querySelector('[aria-label="Fechar camadas"]');
    return {screen:[innerWidth,innerHeight], fitted:r.x>=0&&r.y>=0&&r.right<=width&&r.bottom<=height+1,
      scrollable:body.scrollHeight>body.clientHeight, closeReachable:close.getBoundingClientRect().height>=44,
      editingTool:!!document.querySelector('[data-art-tool="draw"]'), who};
  },{panel,width,height,who});
  assert.deepEqual(layout.screen,[width,height]);
  assert.ok(layout.fitted && layout.closeReachable);
  assert.equal(layout.editingTool,who==="gm");
  if(height<600)assert.ok(layout.scrollable);
  await photo(actor,width+"-"+height+"-"+who+"-layers");
  if(width===320){
    const farRow=panel+" li:nth-child(2) button";
    const zoom=await actor.evaluate(()=>document.querySelector('[data-map-grid-lines]').style.backgroundSize);
    await tap(actor,farRow);
    await actor.waitForSelector(panel,{state:"hidden"});
    await wait(actor,()=>document.activeElement?.matches("[data-map-viewport]"));
    assert.equal(await actor.evaluate(()=>document.querySelector('[data-map-grid-lines]').style.backgroundSize),zoom);
    await wait(actor,sel=>document.querySelector(sel)?.getBoundingClientRect().x<innerWidth,far);
    assert.deepEqual(await writes(actor),{moves:0,layers:0,art:0});
    console.log(JSON.stringify({scenario:"compact player locates art",viewport:"320x568",tap:true,focusOnMap:true,hasEditingTool:false,writes:0}));
  }else{
    await tap(actor,panel+' button[aria-label="Fechar camadas"]');
    await actor.waitForSelector(panel,{state:"hidden"});
  }
  console.log(JSON.stringify({scenario:"compact layers",...layout,touch:"CDP",write:false}));
}
