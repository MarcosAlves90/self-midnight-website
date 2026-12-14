// Synthetic loopback reproduction only.
const { strict:assert }=await import("node:assert");
const { mkdir }=await import("node:fs/promises");
const { randomUUID }=await import("node:crypto");
const t=await taskSpace("Midnight 611 selection QA"),p=t.page("p1");
await p.cdp("Page.bringToFront",{});
console.log({space:t.id});
const base="http://127.0.0.1:19768/tools/benchmarks/mesa-browser/regression.html";
const dir="/tmp/midnight-611-ego";
await mkdir(dir,{recursive:true});
const lead='[data-encounter-participant-id="lead"]';
const marker='[data-scene-marker-surface]';
const image='[data-art-select-key="image:parchment"]';
const text='[data-map-text-label="caption"]';
const remote='[data-remote-vehicle-id="lead"]';
const group='[data-encounter-participant-id="group-a"]';
let mobile=false;
const open=(query="")=>p.goto(base+"?positionControls=1&room="+randomUUID()+query,{timeout:22000});
const click=async(point)=>{
  if(mobile) {
    await p.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{...point,id:1}]});
    await p.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  } else await p.mouse.click(point.x,point.y);
};
const hit=async(selector)=>p.evaluate((sel)=>{
  const node=document.querySelector(sel);
  if(!node) throw Error("No target "+sel);
  const r=node.getBoundingClientRect(), cx=r.x+r.width/2, cy=r.y+r.height/2;
  let best;
  for(let y=Math.max(2,r.top);y<=Math.min(innerHeight-2,r.bottom);y+=2) {
    for(let x=Math.max(2,r.left);x<=Math.min(innerWidth-2,r.right);x+=2) {
      const h=document.elementFromPoint(x,y);
      if(!h || !node.contains(h)) continue;
      const distance=Math.hypot(x-cx,y-cy);
      if(!best||best.distance>distance) best={x,y,distance};
    }
  }
  if(!best)throw Error("No exposed area for "+sel);
  return {x:best.x,y:best.y};
},selector);
const empty=()=>p.evaluate(()=>{
  const map=document.querySelector('[aria-label="Área interativa do mapa"]');
  const r=map.getBoundingClientRect();
  for(let y=Math.max(65,r.top+40);y<Math.min(innerHeight-100,r.bottom-20);y+=14)
    for(let x=Math.max(75,r.left+50);x<Math.min(innerWidth-75,r.right-50);x+=14){
      const target=document.elementFromPoint(x,y);
      if(target?.matches("[data-map-grid]")&&map.contains(target)) return {x,y};
    }
  throw Error("No clear map ground");
});
const count=()=>p.evaluate(()=>[...document.querySelectorAll("[data-canvas-selection-toolbar]")].filter(x=>x.getBoundingClientRect().width).length);
const expectNone=()=>p.waitForFunction(()=>!document.querySelector("[data-canvas-selection-toolbar]") &&
  ![...document.querySelectorAll('[data-encounter-participant-id]')].some(node=>
    node.matches('[aria-pressed="true"]')||node.querySelector('button[aria-pressed="true"]')));
const verifyNoWrites=()=>p.evaluate(()=>{
  const s=window.mesaRegression;
  return [s.writes.length,s.artWrites.length,s.groupWrites.length,s.sceneWrites.length,s.textWrites.length];
});
for (const [w,h,touch] of [[1440,900,false],[390,844,true],[320,690,true],[844,390,true]]) {
  mobile=touch;
  await p.cdp("Emulation.setDeviceMetricsOverride",{width:w,height:h,mobile,deviceScaleFactor:1});
  await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:mobile});
  await open();
  await p.waitForSelector(lead);
  await p.waitForSelector("[data-map-art-image]");
  await expectNone();
  const visibleSheet=await p.evaluate(()=>[...document.querySelectorAll('button[aria-label*="ficha em uso"]')].some(n=>n.getBoundingClientRect().width));
  assert.equal(visibleSheet,true);
  if(w===1440) {
    await p.screenshot({path:dir+"/after-none-desktop.png"});
    await click(await hit(lead));
    const point=await hit(lead);
    await p.mouse.click(point.x,point.y,{button:"right"});
    await p.waitForSelector('[role="menu"]');
    await p.keyboard.press("Escape");
    await p.waitForFunction(()=>!document.querySelector('[role="menu"]'));
    assert.equal(await count(),1);
    await p.focus('loc=role:group[name="Área interativa do mapa"]');
    await p.keyboard.press("Escape");
    await expectNone();
    console.log({menuEscapeFirst:true,secondEscapeCleared:true});
  }
  await click(await hit(lead));
  await p.waitForSelector("[data-canvas-selection-toolbar]");
  await click(await hit(marker));
  await p.waitForFunction(()=>[...document.querySelectorAll("[data-canvas-selection-toolbar]")].some(n=>n.textContent.includes("Synthetic note")));
  assert.equal(await count(),1);
  await click(await empty());
  await expectNone();
  await click(await hit(remote));
  await p.waitForFunction(()=>[...document.querySelectorAll("[data-canvas-selection-toolbar]")].some(n=>n.textContent.includes("Synthetic Rover")));
  await p.focus('loc=role:group[name="Área interativa do mapa"]');
  await p.keyboard.press("Escape");
  await expectNone();
  await click(await hit(group));
  await p.waitForFunction(()=>[...document.querySelectorAll("[data-canvas-selection-toolbar]")].some(n=>n.textContent.includes("Grupo")));
  await click(await empty());
  await expectNone();
  assert.deepEqual(await verifyNoWrites(),[0,0,0,0,0]);
  if(w===320)await p.screenshot({path:dir+"/320-cleared.png"});
  console.log({w,touch,initialNone:true,markerDidNotReselect:true,remoteEscape:true,groupClear:true,sheetRetained:true,writes:0});
}
await p.cdp("Emulation.setDeviceMetricsOverride",{width:1440,height:900,mobile:false,deviceScaleFactor:1});
await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:false});
mobile=false;
await open();
await p.waitForSelector(image);
await p.keyboard.down("Shift");
try { await click(await hit(lead)); await click(await hit(image)); }
finally { await p.keyboard.up("Shift"); }
await p.waitForSelector('loc=role:button[name="Agrupar"]');
await p.focus('loc=role:button[name="Agrupar"]');
await p.keyboard.press("Escape");
await p.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="Área interativa do mapa" &&
  !document.querySelector("[data-group-member-selected]"));
assert.deepEqual(await verifyNoWrites(),[0,0,0,0,0]);
await p.screenshot({path:dir+"/after-group-escape-focus.png"});
console.log({multiEscapeFocus:true,visibleChoices:0,writes:0});
await click(await hit(text));
await p.waitForSelector("[data-canvas-selection-toolbar]");
await click(await hit(image));
await p.waitForFunction(()=>[...document.querySelectorAll("[data-canvas-selection-toolbar]")].some(n=>n.textContent.includes("Imagem")||n.textContent.includes("imagem")));
await p.evaluate(()=>window.mesaRegression.removeImageSnapshot());
await expectNone();
assert.deepEqual(await verifyNoWrites(),[0,0,0,0,0]);
console.log({textToImage:true,snapshotRemovalCleared:true,writes:0});
