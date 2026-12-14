// Synthetic loopback UI only.
const { strict:assert }=await import("node:assert");
const { randomUUID }=await import("node:crypto");
const { mkdir }=await import("node:fs/promises");
const t=await taskSpace("Midnight 612 tool rail QA"),p=t.page("p1");
await p.cdp("Page.bringToFront",{});
console.log({space:t.id});
const evidence="/tmp/midnight-612-ego";
await mkdir(evidence,{recursive:true});
const rail='[data-tabletop-zone="tools"]';
const tool=(name)=>`[data-art-tool="${name}"]`;
const text=(name)=>`loc=role:tooltip[name="${name}"]`;
const sleep=(ms)=>new Promise((resolve)=>setTimeout(resolve,ms));
const open=(suffix="")=>p.goto(
  "http://127.0.0.1:19771/tools/benchmarks/mesa-browser/regression.html?positionControls=1&layerTiming=1&room="+randomUUID()+suffix);
const point=async(sel)=>p.evaluate(s=>{
  const t=document.querySelector(s),r=t?.getBoundingClientRect();
  if(!r||r.width<2||r.height<2)throw Error("Unavailable: "+s);
  const q={x:r.left+r.width/2,y:r.top+r.height/2};
  if(!t.contains(document.elementFromPoint(q.x,q.y)))throw Error("Obscured: "+s);
  return q;
},sel);
const metrics=async(width,height,mobile)=>{
  await p.cdp("Emulation.setDeviceMetricsOverride",{width,height,mobile,deviceScaleFactor:1});
  await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:mobile});
};
const noHint=()=>p.waitForFunction(()=>!document.querySelector('[role="tooltip"]'));
const active=(name)=>p.evaluate(s=>document.querySelector(s).getAttribute("aria-pressed"),tool(name));
let mobilePressId=0;
const start=async(pt)=>p.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{...pt,id:++mobilePressId}]});
const end=()=>p.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
const tap=async(sel)=>{await start(await point(sel));await end();};
const press=async(sel,label)=>{
  await start(await point(sel));
  await p.waitForSelector(text(label),{timeout:2500});
  await end();
};
for(const [w,h] of [[1440,900],[900,390],[640,280]]){
  await metrics(w,h,false);
  await open();
  await p.waitForSelector(tool("cursor"));
  await p.waitForFunction(()=>document.querySelector('[data-tabletop-zone="tools"]')?.getBoundingClientRect().width<=60);
  const data=await p.evaluate(()=>{
    const rail=document.querySelector('[data-tabletop-zone="tools"]');
    const r=rail.getBoundingClientRect();
    const controls=[...rail.querySelectorAll('[data-art-tool]')];
    const scroll=rail.querySelector('[aria-label="Desenho e imagem do mapa"]');
    return {
      w:Math.round(r.width),h:Math.round(r.height),visibleLabels:controls.some(b=>b.innerText.trim()),
      nativeTitles:controls.some(b=>b.hasAttribute("title")),fullTargets:controls.every(b=>b.offsetHeight>=44&&b.offsetWidth>=44),
      columns:new Set(controls.map(b=>Math.round(b.getBoundingClientRect().left))).size,
      scroll:scroll.scrollHeight>scroll.clientHeight,
    };
  });
  assert.equal(data.visibleLabels,false);
  assert.equal(data.nativeTitles,false);
  assert.equal(data.fullTargets,true);
  assert.equal(data.columns,1);
  const cursor=await point(tool("cursor"));
  await p.mouse.move(cursor.x,cursor.y);
  await sleep(220);
  assert.equal(await p.evaluate(()=>!!document.querySelector('[role="tooltip"]')),false);
  await p.waitForSelector(text("Cursor: selecione peças ou arraste o mapa"),{timeout:2200});
  if(w===1440)await p.screenshot({path:evidence+"/1440-hover-rail.png"});
  await p.mouse.move(cursor.x-70,cursor.y);
  await noHint();
  await p.focus(tool("layers"));
  await p.waitForSelector(text("Camadas do mapa"),{timeout:2200});
  await point(tool("layers"));
  await p.keyboard.press("Escape");
  await noHint();
  assert.equal(await p.evaluate(s=>document.activeElement?.matches(s),tool("layers")),true);
  if(h<400)assert.equal(data.scroll,true);
  await p.screenshot({path:`${evidence}/${w}-desktop-rail.png`});
  console.log({viewport:[w,h],...data,delayedHover:true,keyboard:true,escape:true,scrolledFocusHittable:true});
}

for(const [w,h] of [[1440,900],[640,280]]){
  await metrics(w,h,false);
  await open();
  await p.waitForSelector(tool("draw"));
  await p.click(tool("draw"));
  await p.waitForSelector('[data-tabletop-tool-panel]');
  const boxes=await p.evaluate(()=>{
    const field=document.querySelector('[data-tabletop-tool-panel]');
    const box=field.getBoundingClientRect();
    const zones=["tools","camera","pieces","play","application","navigation"];
    const overlapping=zones.filter(name=>{
      const element=document.querySelector('[data-tabletop-zone="'+name+'"]');
      if(!element||getComputedStyle(element).visibility==="hidden") return false;
      const r=element.getBoundingClientRect();
      return r.width>0&&r.height>0&&box.left<r.right&&r.left<box.right&&box.top<r.bottom&&r.top<box.bottom;
    });
    return {overlapping,box:box.toJSON(),scroll:field.scrollHeight>field.clientHeight};
  });
  assert.deepEqual(boxes.overlapping,[]);
  await p.focus('loc=role:combobox[name="Grossura do pincel"]');
  await point('[data-tabletop-tool-panel] select');
  await p.screenshot({path:`${evidence}/${w}-brush-bounds.png`});
  console.log({viewport:[w,h],brushNoDockOverlap:true,brushFocusHittable:true,brushScroll:boxes.scroll});
}

await metrics(1440,900,false);
await open("&role=player");
await p.waitForSelector(tool("layers"));
assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('[data-art-tool]')].map(b=>b.dataset.artTool)),["layers"]);
await p.click(tool("layers"));
await p.waitForFunction(()=>document.querySelector('[data-art-tool="layers"]').getAttribute("aria-expanded")==="true");
console.log({reader:"player",layersOnly:true});

for(const [w,h] of [[390,844],[320,690],[844,390]]){
  await metrics(w,h,true);
  await open();
  await p.waitForSelector('[data-tabletop-mobile-command="tools"]');
  await tap('[data-tabletop-mobile-command="tools"]');
  await p.waitForSelector(tool("draw"));
  assert.equal(await p.evaluate(s=>document.querySelector(s).innerText.trim(),tool("draw")),"Lápis");
  const cursorWas=await active("cursor");
  await press(tool("draw"),"Lápis");
  assert.equal(await active("cursor"),cursorWas);
  assert.equal(await active("draw"),"false");
  await noHint();
  await press(tool("image"),"Imagem e desenhos");
  assert.equal(await p.evaluate(()=>!!document.querySelector('[role="menu"]')),false);
  await noHint();
  await press(tool("layers"),"Camadas do mapa");
  assert.equal(await p.evaluate(s=>document.querySelector(s).getAttribute("aria-expanded"),tool("layers")),"false");
  if(w===390)await p.screenshot({path:evidence+"/390-held-layer-tip.png"});
  await noHint();
  const draw=await point(tool("draw"));
  await start(draw);
  await p.cdp("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:draw.x+17,y:draw.y,id:mobilePressId}]});
  await sleep(640);
  assert.equal(await p.evaluate(()=>!!document.querySelector('[role="tooltip"]')),false);
  await end();
  assert.equal(await active("draw"),"false");
  await tap(tool("draw"));
  await p.waitForSelector('[aria-label="Ajustes do lápis"]');
  assert.equal(await active("draw"),"true");
  await tap(tool("image"));
  await p.waitForSelector('[role="menu"]');
  await p.keyboard.press("Escape");
  await p.waitForFunction(()=>!document.querySelector('[role="menu"]'));
  await tap(tool("layers"));
  await p.waitForFunction(s=>document.querySelector(s)?.getAttribute("aria-expanded")==="true",tool("layers"));
  assert.equal(await p.evaluate(()=>window.mesaRegression.writes.length + window.mesaRegression.artWrites.length),0);
  console.log({viewport:[w,h],labels:true,holdOrdinaryOnlyHelp:true,holdImageOnlyHelp:true,holdLayersOnlyHelp:true,
    moveCancels:true,tapBrush:true,tapImage:true,tapLayers:true,writes:0});
}
