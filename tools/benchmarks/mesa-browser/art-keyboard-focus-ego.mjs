// Synthetic runtime focus and movement only. No hosted tabletop access.
const {strict:assert}=await import("node:assert");
const {mkdir}=await import("node:fs/promises");
const {space,port=19738,evidence}=artFocusOptions;
const p=(await taskSpace(space)).page("p1");
const base="http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html";
const viewport="[data-map-viewport]";
const wait=(fn,arg)=>p.waitForFunction(fn,arg,{timeout:6000}).catch(async error=>{
  console.error(String(fn),await p.evaluate(()=>({active:document.activeElement?.outerHTML.slice(0,260),
    dock:document.querySelector("[data-canvas-selection-toolbar]")?.textContent})));
  throw error;
});
const shot=async(name)=>{if(evidence)await p.screenshot({path:evidence+"/"+name+".png"});};
if(evidence)await mkdir(evidence,{recursive:true});
const pieces=[["image","parchment"],["stroke","ink"],["text","caption"]];
const focusOf=id=>'[data-map-art-id="'+id+'"] [data-map-art-select-control]';
const bodyOf=(kind,id)=>'[data-art-select-key="'+kind+':'+id+'"]';
const dock='[data-tabletop-zone="selection"]';
const model=(kind,id)=>p.evaluate(({kind,id})=>window.mesaRegression.artAnchor(kind,id),{kind,id});
async function board(width,height,mobile,extra=""){
  await p.cdp("Emulation.setDeviceMetricsOverride",{width,height,mobile,deviceScaleFactor:1});
  await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:mobile});
  await p.cdp("Page.bringToFront",{});
  await p.goto(base+"?artReload=1&room="+crypto.randomUUID()+extra);
  await wait(({width,height})=>innerWidth===width&&innerHeight===height&&!!window.mesaRegression,{width,height});
}
async function inspect(kind,id){
  const data=await p.evaluate(({focus,body})=>{
    const e=document.querySelector(focus), paint=document.querySelector(body), r=paint.getBoundingClientRect();
    const keys=getComputedStyle(e), b=e.getBoundingClientRect();
    let hittable=false;
    for(let y=Math.max(0,r.top);y<=Math.min(innerHeight-1,r.bottom)&&!hittable;y+=2)
      for(let x=Math.max(0,r.left);x<=Math.min(innerWidth-1,r.right)&&!hittable;x+=2)
        hittable=paint.contains(document.elementFromPoint(x,y));
    return {hit:hittable,focus:document.activeElement===e,tabIndex:e.tabIndex,outline:keys.outlineStyle,
      noninteractive:keys.pointerEvents==="none",icon:e.childElementCount,clipped:b.left>=-1&&b.top>=-1&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1};
  },{focus:focusOf(id),body:bodyOf(kind,id)});
  assert.deepEqual(data,{hit:true,focus:true,tabIndex:0,outline:"solid",noninteractive:true,icon:0,clipped:true},kind);
  return data;
}
for(const [width,height,mobile] of [[1440,900,false],[390,844,true],[844,390,true]]){
  for(const [kind,id] of pieces){
    await board(width,height,mobile);
    const focus=focusOf(id);
    await p.waitForSelector(focus);
    await p.keyboard.press("Tab"); // establish keyboard input modality before focusing the item
    await p.focus(focus);
    await wait(s=>document.querySelector(s)?.matches(":focus-visible"),focus);
    const initial=await model(kind,id);
    const checks=await inspect(kind,id);
    await shot(width+"-"+kind+"-keyboard-focus");
    assert.equal(await p.evaluate(s=>document.querySelectorAll(s).length,dock+" [data-canvas-position-trigger]"),1);
    await p.keyboard.press("ArrowRight");
    await wait(({kind,id,initial})=>window.mesaRegression.artAnchor(kind,id)?.revision===initial.revision+1,{kind,id,initial});
    assert.equal((await model(kind,id)).x,initial.x+0.25);
    assert.equal(await p.evaluate(s=>document.activeElement.matches(s),focus),true,"focus persists through save");
    await p.keyboard.press("Shift+ArrowDown");
    await wait(({kind,id,initial})=>window.mesaRegression.artAnchor(kind,id)?.revision===initial.revision+2,{kind,id,initial});
    assert.equal((await model(kind,id)).y,initial.y+1);
    await p.keyboard.press("Escape");
    await wait(({viewport,focus})=>document.activeElement.matches(viewport)&&document.querySelector(focus)?.classList.contains("sr-only"),{viewport,focus});
    const tokenX=()=>p.evaluate(()=>document.querySelector('[data-encounter-participant-id="lead"]').getBoundingClientRect().x);
    const previous=await tokenX();
    await p.keyboard.press("ArrowLeft");
    await wait(x=>Math.abs(document.querySelector('[data-encounter-participant-id="lead"]').getBoundingClientRect().x-x)>5,previous);
    assert.equal((await model(kind,id)).revision,initial.revision+2,"map-focused arrow pans without moving selected art");
    const committed=await model(kind,id);
    await p.reload();
    await wait(({kind,id,committed})=>window.mesaRegression?.artAnchor(kind,id)?.revision===committed.revision,{kind,id,committed});
    assert.deepEqual(await model(kind,id),committed);
    console.log(JSON.stringify({viewport:width+"x"+height,kind,keyboardMove:[0.25,1],mapPan:true,focusAndHit:checks,revisionAfterReload:committed.revision}));
  }
}
await board(1440,900,false,"&indicators=1");
for(const [kind,id] of pieces){
  await p.focus(focusOf(id));
  const info=await p.evaluate(({kind,focus,dock})=>{
    const e=document.querySelector(focus), indicator=document.querySelector('[data-canvas-art-indicator="'+kind+'"] [data-canvas-indicator="positionLock"]');
    return {status:!!indicator&&getComputedStyle(indicator).pointerEvents==="none",keyboardLabel:e.getAttribute("aria-label"),
      positioning:!!document.querySelector(dock+" [data-canvas-position-trigger]")};
  },{kind,focus:focusOf(id),dock});
  const initial=await model(kind,id);
  await p.keyboard.press("ArrowRight");
  assert.deepEqual(await model(kind,id),initial);
  assert.equal(info.status,true);
  assert.equal(info.positioning,false);
  assert.equal(info.keyboardLabel.includes("mover"),false);
  await shot("locked-"+kind);
}
assert.equal(await p.evaluate(()=>window.mesaRegression.artWrites.length),0);
console.log(JSON.stringify({scenario:"selected lock cues",locked:["image","stroke","text"],sharedNoninteractiveCue:true,positioning:false,writes:0}));
