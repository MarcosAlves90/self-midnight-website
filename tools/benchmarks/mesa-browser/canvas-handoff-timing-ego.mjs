// Observes the separate group, text and drawing handoffs, without changing their production behavior.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { space, port = 19638 } = handoffOptions;
const task = await taskSpace(space), actor=task.page("p1"), peer=task.page("p2");
const wait=(page,fn,arg)=>page.waitForFunction(fn,arg,{timeout:9000});
const hitStroke='[data-art-select-key="stroke:ink"]';
const textSel='[data-map-text-label]';
const groupSel='[data-canvas-group^="fixture-group-"]';
const pen='[data-map-art-hit-area][aria-label^="Lápis no mapa"]';
const flight='svg[data-map-art-marks]:not([data-stroke-ink]) g polyline';
const field='[data-map-text-editor] textarea';

for(const page of [actor,peer]){
  await page.cdp("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await page.cdp("Emulation.setTouchEmulationEnabled",{enabled:false});
}
async function open(){
  const url="http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?layerTiming=1&artReload=1&room="+randomUUID();
  await peer.goto(url+"&role=player");
  await actor.goto(url);
  await actor.cdp("Page.bringToFront",{});
  for(const page of [actor,peer])await page.waitForSelector('[data-map-text-label="caption"]');
  return url;
}
function observe(page, selector,key,wantedText) {
  return page.evaluate(({selector,key,wantedText})=>{
    window.handoffTiming ??= {};
    function update(){
      const matches=[...document.querySelectorAll(selector)].some(e=>!wantedText||e.textContent===wantedText);
      if(matches) window.handoffTiming[key]??=Date.now();
      return matches;
    }
    if(update()) return;
    const observer=new MutationObserver(()=>{if(update())observer.disconnect();});
    observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["data-canvas-group","data-stroke-ink"]});
  },{selector,key,wantedText});
}
async function arm(event) {
  await actor.evaluate(event=>{
    window.mesaRegression.hold("write");
    window.handoffTiming ??= {};
    document.addEventListener(event,()=>window.handoffTiming.event=Date.now(),{capture:true,once:true});
  },event);
}
async function release(){
  await wait(actor,()=>window.mesaRegression.pending("write")===1);
  return actor.evaluate(async()=>{
    const entry=window.mesaRegression.canvasTimings[0];
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,500-(Date.now()-entry.requestedAt))));
    window.mesaRegression.release("write");
  });
}
async function log(kind,extra={}){
  const local=await actor.evaluate(()=>({ stamps:window.handoffTiming, writes:window.mesaRegression.canvasTimings }));
  const remote=await peer.evaluate(()=>window.handoffTiming);
  assert.equal(local.writes.length,1);
  assert.ok(local.writes[0].committedAt>=local.stamps.event);
  assert.ok(local.stamps.rendered>=local.stamps.event);
  assert.ok(remote.rendered>=local.writes[0].committedAt);
  console.log(JSON.stringify({scenario:kind, eventToLocalMs:local.stamps.rendered-local.stamps.event,
    eventToCommitMs:local.writes[0].committedAt-local.stamps.event,
    commitToObserverMs:remote.rendered-local.writes[0].committedAt, ...extra}));
}

await open();
await actor.keyboard.down("Shift");
try{
  const point=await actor.evaluate(sel=>{
    const line=document.querySelector(sel),matrix=line.getScreenCTM();
    for(const x of [1,2,3.2]){
      const p=new DOMPoint(x,2).matrixTransform(matrix);
      if(document.elementFromPoint(p.x,p.y)===line)return {x:p.x,y:p.y};
    }
    throw Error("No stroke to select");
  },hitStroke);
  await actor.mouse.click(point.x,point.y,{label:"Choose first group member"});
  await actor.click('[data-map-text-label="caption"]',{label:"Choose second group member"});
}finally{await actor.keyboard.up("Shift");}
await observe(actor,groupSel,"rendered");
await observe(peer,groupSel,"rendered");
await arm("click");
await actor.click('loc=role:button[name="Agrupar"]',{label:"Group two board objects"});
await wait(actor,()=>window.mesaRegression.pending("write")===1);
assert.equal(await actor.evaluate(sel=>!!document.querySelector(sel),groupSel),false);
assert.equal(await actor.evaluate(()=>document.querySelectorAll("[data-group-member-selected]").length),2);
await release();
for(const page of [actor,peer]) await wait(page,()=>Number.isFinite(window.handoffTiming?.rendered));
await log("group",{beforeCommit:"selected members stay highlighted, saved group not yet painted"});

await open();
const text="Timing fixture text label";
await actor.click('button[aria-label="Texto"]',{label:"Choose the text tool"});
await actor.waitForSelector('[data-map-art-hit-area][aria-label^="Texto no mapa"]');
await actor.keyboard.press("Enter");
await actor.waitForSelector(field);
await actor.cdp("Input.insertText",{text});
await observe(actor,textSel,"rendered",text);
await observe(peer,textSel,"rendered",text);
await arm("keydown");
await actor.keyboard.press("Enter");
await wait(actor,()=>window.mesaRegression.pending("write")===1);
assert.equal(await actor.evaluate(sel=>document.querySelector(sel)?.value,field),text);
assert.equal(await peer.evaluate(({textSel,text})=>[...document.querySelectorAll(textSel)].some(e=>e.textContent===text),{textSel,text}),false);
await release();
for(const page of [actor,peer]) await wait(page,()=>Number.isFinite(window.handoffTiming?.rendered));
await log("text",{beforeCommit:"local draft stays visible; durable label waits for save"});

await open();
await actor.click('[data-art-tool="draw"]',{label:"Choose the pencil tool"});
await actor.waitForSelector(pen);
const points=await actor.evaluate(sel=>{
  for(let y=170;y<innerHeight-35;y+=17)for(let x=85;x<innerWidth-95;x+=13){
    const points=[{x,y},{x:x+28,y:y+6},{x:x+58,y:y+4}];
    if(points.every(p=>document.elementFromPoint(p.x,p.y)?.matches(sel)))return points;
  }
  throw Error("No exposed stroke area");
},pen);
const saved='svg[data-stroke-ink]:not([data-stroke-ink="ink"])';
await observe(peer,saved,"rendered");
await actor.cdp("Page.bringToFront",{});
await observe(actor,saved,"rendered");
await arm("pointerup");
// Do not inspect the peer mid-gesture: Ego changes the focused tab and
// production correctly cancels a pencil gesture on window blur.
await actor.mouse.move(points[0].x,points[0].y,{label:"Aim at drawing start"});
await actor.mouse.down();
for(const point of points.slice(1)) await actor.mouse.move(point.x,point.y,{label:"Paint pencil trail"});
await wait(actor, sel=>document.querySelector(sel)?.getAttribute("points")?.trim().split(/\s+/).length>1, flight);
await actor.mouse.up();
await wait(actor,()=>window.mesaRegression.pending("write")===1);
assert.equal(await actor.evaluate(sel=>!!document.querySelector(sel),flight),true);
assert.equal(await peer.evaluate(sel=>!!document.querySelector(sel),saved),false);
await release();
for(const page of [actor,peer]) await wait(page,()=>Number.isFinite(window.handoffTiming?.rendered));
await log("drawing",{beforeCommit:"local pencil trail remains visible with write held"});
