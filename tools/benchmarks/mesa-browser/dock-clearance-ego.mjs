// Fictional scene with the production workspace. No production data or round changes.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { space, port=19710, evidence, baseline=false } = clearanceOptions;
const p=(await taskSpace(space)).page("p1");
if(evidence)await mkdir(evidence,{recursive:true});
const viewports=[[320,568,true],[390,844,true],[844,390,true],[768,1024,true],[1440,900,false]];
const selectors={play:'[data-tabletop-zone="play"]',pieces:'[data-tabletop-zone="pieces"]',tools:'[data-tabletop-zone="tools"]',
  camera:'[data-tabletop-zone="camera"]',selection:'[data-tabletop-zone="selection"]',group:'[data-tabletop-group-controls]',dice:'[data-dice-live]'};
const rail='[data-tabletop-zone="play"]';
const layers='[data-tabletop-layers-panel]';
const layerTrigger='[data-art-tool="layers"]';
const tray='[data-tabletop-zone="pieces"]';
const trayButton=tray+(baseline?' button[aria-controls="table-pieces-body"]':' button[data-piece-toggle]');
const expand=baseline?'button[aria-label="Expandir bandeja"]':trayButton;
const collapse=baseline?'button[aria-label="Recolher bandeja"]':trayButton;
const settle=()=>p.waitForFunction(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))),undefined,{timeout:7000});
const wait=(fn,arg)=>p.waitForFunction(fn,arg,{timeout:9000});
const shot=async(name)=>{if(evidence)await p.screenshot({path:evidence+"/"+name+".png"});};
const hit=sel=>p.evaluate(sel=>{
  const node=document.querySelector(sel),r=node?.getBoundingClientRect();
  if(!r)return false;
  return node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
},sel);
const layout=()=>p.evaluate(selectors=>{
  const areas={};
  for(const [key,selector] of Object.entries(selectors)){
    const el=document.querySelector(selector),r=el?.getBoundingClientRect();
    if(!r?.width||!r.height||getComputedStyle(el).visibility==="hidden")continue;
    areas[key]={left:r.left,top:r.top,right:r.right,bottom:r.bottom};
  }
  const keys=Object.keys(areas);
  const overlaps=keys.flatMap((key,i)=>keys.slice(i+1).filter(other=>{
    const a=areas[key],b=areas[other];
    return a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
  }).map(other=>key+":"+other));
  const art=document.querySelector('[data-map-art-object="image"] button[aria-label="Redimensionar imagem"]');
  const r=art?.getBoundingClientRect();
  const handle=!!r&&art.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  const counts=window.mesaRegression;
  return {areas,overlaps,handle,priority:document.querySelector('[data-encounter-workspace]').hasAttribute('data-tabletop-tray-priority'),
    railsInert:[...document.querySelectorAll('[data-tabletop-zone="play"],[data-tabletop-zone="tools"]')].every(e=>e.inert),
    writes:counts.writes.length+counts.artWrites.length+counts.groupWrites.length+counts.layerWrites.length,
    camera:(()=>{
      const r=document.querySelector('[data-encounter-participant-id="lead"]')?.getBoundingClientRect();
      return r ? [Math.round(r.x),Math.round(r.y)].join(":") : undefined;
    })()};
},selectors);
async function inspect(label,state){
  await settle();
  const measured=await layout();
  console.log(JSON.stringify({viewport:label,state,...measured}));
  if(!baseline){
    assert.deepEqual(measured.overlaps,[],label+" "+state+" intersects");
    assert.equal(measured.handle,true,label+" "+state+" image grip is not hittable");
    if(measured.areas.group)assert(await hit('[data-tabletop-group-controls] button'),label+" group action is not hittable");
    assert(await p.evaluate(()=>[...document.querySelectorAll('[aria-label="Categorias de peças"] button')].every(btn=>{
      const box=btn.getBoundingClientRect(),text=btn.querySelector("span")?.getBoundingClientRect();
      const fits = text?.width ? text.left>=box.left-1&&text.right<=box.right+1 : !!(btn.getAttribute("aria-label") || btn.title);
      return fits&&btn.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
    })),label+" tray category label or hit target exceeds its slot");
    assert.equal(measured.writes,0);
    for(const [name,b] of Object.entries(measured.areas)){
      const [w,h]=label.split("x").map(Number);
      assert(b.left>=-1&&b.top>=-1&&b.right<=w+1&&b.bottom<=h+1,label+" "+name+" out of bounds");
    }
  }
  return measured;
}
async function key(sel,key="Enter"){
  await p.focus(sel);
  await p.keyboard.press(key);
}
let touchId=20;
async function tap(sel){
  const point=await p.evaluate(sel=>{
    const node=document.querySelector(sel),r=node?.getBoundingClientRect();
    if(!r)throw Error("No touch target: "+sel);
    const x=r.x+r.width/2, y=r.y+r.height/2;
    if(!node.contains(document.elementFromPoint(x,y)))throw Error("Occluded touch target: "+sel);
    return {x,y};
  },sel);
  await p.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{...point,id:touchId++}]});
  await p.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
}
async function dice(){
  await p.cdp("Page.bringToFront",{});
  await wait(()=>document.visibilityState==="visible"&&window.mesaRegression?.diceReceiptReads>0);
  await p.evaluate(()=>window.mesaRegression.rollDice());
  await p.waitForSelector(selectors.dice);
}
for(const [width,height,mobile] of viewports){
  const label=width+"x"+height;
  const priority=width<992||height<=544;
  await p.cdp("Page.bringToFront",{});
  await p.cdp("Emulation.setDeviceMetricsOverride",{width,height,mobile,deviceScaleFactor:1});
  await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:mobile});
  await p.cdp("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
  await p.goto("http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?contextMenus=1&preferences=1&positionControls=1&preferenceRoom="+randomUUID()+"&room="+randomUUID(),{timeout:26000});
  await wait(({width,height})=>innerWidth===width&&innerHeight===height&&window.mesaRegression?.layerReads>0,{width,height});
  await p.focus('[data-map-art-object="image"] [data-map-art-select-control]');
  await p.waitForSelector('[data-map-art-object="image"] button[aria-label="Redimensionar imagem"]');
  await dice();
  const compact=await inspect(label,"compact rails and tray");
  await shot(label+"-compact-dice");
  await key(rail+' button[aria-label="Expandir barra da mesa"]');
  await wait(s=>document.querySelector(s)?.getAttribute("data-collapsed")!=="true",rail);
  await inspect(label,"expanded sidebar, compact tray");
  await shot(label+"-sidebar");
  await key(rail+' button[aria-label="Recolher barra da mesa"]');

  await key(expand);
  await wait(s=>document.querySelector(s)?.dataset.trayMode==="expanded",tray);
  if(!baseline)await wait(expected=>document.querySelector('[data-encounter-workspace]').hasAttribute("data-tabletop-tray-priority")===expected,priority);
  await dice();
  const expanded=await inspect(label,"expanded tray");
  if(!baseline){
    assert.equal(expanded.railsInert,priority);
    assert.equal(expanded.camera,compact.camera);
    assert(await hit(collapse),label+" tray close button hidden");
  }
  await shot(label+"-expanded-dice");
  if(priority&&!baseline){
    await p.focus(trayButton);
    for(let i=0;i<12;i++){
      await p.keyboard.press("Tab");
      assert.equal(await p.evaluate(()=>!!document.activeElement?.closest('[data-tabletop-zone="play"],[data-tabletop-zone="tools"]')),false);
    }
  }
  await key(collapse,"Escape");
  await wait(s=>document.querySelector(s)?.getAttribute("data-tray-mode")==="compact",tray);
  if(!baseline)await wait(s=>document.activeElement?.matches(s),trayButton);
  if(width===390&&!baseline){
    await tap(expand);
    await wait(()=>document.querySelector('[data-encounter-workspace]').hasAttribute('data-tabletop-tray-priority'));
    await tap(collapse);
    await wait(s=>document.querySelector(s)?.getAttribute("data-tray-mode")==="closed",tray);
    await tap(trayButton);
    await wait(s=>document.querySelector(s)?.getAttribute("data-tray-mode")==="compact",tray);
    console.log(JSON.stringify({viewport:label,scenario:"CDP touch tray controls",opened:true,closed:true}));
  }
  if(!baseline){
    await key(trayButton);
    await wait(s=>document.querySelector(s)?.dataset.trayMode==="expanded",tray);
  }
  await key(trayButton);
  await wait(s=>document.querySelector(s)?.getAttribute("data-tray-mode")==="closed",tray);
  await dice();
  const closed=await inspect(label,"closed tray");
  if(!baseline)assert.equal(closed.camera,compact.camera);
  await shot(label+"-closed");
  await key(trayButton);
  await wait(s=>document.querySelector(s)?.getAttribute("data-tray-mode")==="compact",tray);
  await key(layerTrigger);
  await p.waitForSelector(layers);
  await p.waitForSelector(layers+" ol");
  assert(await hit(layers+' button[aria-label="Fechar camadas"]'));
  await shot(label+"-layers");
  await p.keyboard.press("Escape");
  await p.waitForSelector(layers,{state:"hidden"});
  await wait(s=>document.activeElement?.matches(s),layerTrigger);
  const after=await inspect(label,"after layers dismissal");
  if(!baseline)assert.equal(after.camera,compact.camera);
}


if(!baseline){
  // A resize can hide a rail that already owns focus while the tray is expanded.
  await key(expand);
  await wait(s=>document.querySelector(s)?.dataset.trayMode==="expanded",tray);
  await p.focus(layerTrigger);
  await wait(s=>document.activeElement?.matches(s),layerTrigger);
  // Height alone must activate priority even when the workspace stays wide.
  await p.cdp("Emulation.setDeviceMetricsOverride",{width:1440,height:390,mobile:false,deviceScaleFactor:1});
  await wait(s=>document.querySelector('[data-encounter-workspace]').hasAttribute('data-tabletop-tray-priority')&&
    document.activeElement?.matches(s),trayButton);
  const wideShort=await inspect("1440x390","short viewport, wide workspace");
  assert(wideShort.railsInert);
  await p.cdp("Emulation.setDeviceMetricsOverride",{width:844,height:390,mobile:true,deviceScaleFactor:1});
  await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:true});
  await wait(s=>document.querySelector('[data-encounter-workspace]').hasAttribute('data-tabletop-tray-priority')&&
    document.activeElement?.matches(s),trayButton);
  assert(await hit(collapse));
  const result=await inspect("844x390","resize with focused rail");
  assert(result.railsInert);
  await shot("844x390-resize-focus");
  await key(collapse,"Escape");
  await wait(s=>document.activeElement?.matches(s),trayButton);
  await wait(()=>!document.querySelector('[data-encounter-workspace]').hasAttribute('data-tabletop-tray-priority'));
  console.log(JSON.stringify({viewport:"844x390",scenario:"priority transition",focusTransferredToTray:true,
    escapedToTrayControl:true,railsReactivated:true,writes:0}));
  const beforePan=(await layout()).camera;
  const blank=await p.evaluate(()=>{
    const board = document.querySelector("[data-map-viewport]");
    const rect = board.getBoundingClientRect();
    for(let y=rect.y+110;y<rect.bottom-90;y+=14)for(let x=rect.x+90;x<rect.right-90;x+=14){
      const start=document.elementFromPoint(x,y), end=document.elementFromPoint(x+42,y);
      const ground=e=>e?.matches('[data-map-grid],[data-map-viewport]')&&board.contains(e);
      if(ground(start)&&ground(end))return{x,y};
    }
    throw Error("No exposed pan surface");
  });
  const id=touchId++;
  await p.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{...blank,id}]});
  await p.cdp("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:blank.x+42,y:blank.y,id}]});
  await p.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await settle();
  const afterPan=await layout();
  assert.notEqual(afterPan.camera,beforePan,"canvas must still pan underneath the safe docks");
  assert.equal(afterPan.writes,0);
  console.log(JSON.stringify({viewport:"844x390",scenario:"CDP touch pans the map after dismissal",cameraMoved:true,writes:0}));

}


// A large diagonal's bounding rectangle may fill the viewport although its ink does not.
if(!baseline){
  await p.cdp("Emulation.setDeviceMetricsOverride",{width:320,height:568,mobile:true,deviceScaleFactor:1});
  await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:true});
  await p.goto("http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?resizeShape=oversized&inkWidth=12&room="+randomUUID(),{timeout:26000});
  const focus='[data-map-art-object="stroke"] button[data-map-art-select-control]';
  const resize='[data-map-art-object="stroke"] button[aria-label="Redimensionar desenho"]';
  await p.cdp("Page.bringToFront",{});
  await wait(()=>{
    const rect=document.querySelector('[data-stroke-ink="ink"]')?.getBoundingClientRect();
    return innerWidth===320&&innerHeight===568&&rect&&rect.left<0&&rect.top<0&&rect.right>innerWidth&&rect.bottom>innerHeight;
  });
  await p.waitForSelector(focus);
  await p.focus('[data-map-viewport]');
  await p.focus(focus);
  await p.waitForSelector(resize);
  await settle();
  const result=await p.evaluate(({focus,resize})=>{
    const svg=document.querySelector('[data-stroke-ink="ink"]').getBoundingClientRect();
    const proxy=document.querySelector(focus), handle=document.querySelector(resize), r=handle.getBoundingClientRect();
    const docks=[...document.querySelectorAll('[data-tabletop-zone="play"],[data-tabletop-zone="tools"],[data-tabletop-zone="pieces"],[data-tabletop-zone="camera"],[data-tabletop-zone="selection"],[data-tabletop-group-controls]')]
      .map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.height);
    const separate=(a,b)=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top;
    const focusedBounds=proxy.getBoundingClientRect();
    return {oversized:svg.left<0&&svg.top<0&&svg.right>innerWidth&&svg.bottom>innerHeight,
      dockClear:docks.every(d=>separate(r,d)),resizeHittable:handle.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
      proxyClickThrough:getComputedStyle(proxy).pointerEvents==="none"&&proxy.childElementCount===0,
      focusClipped:focusedBounds.left>=0&&focusedBounds.top>=0&&focusedBounds.right<=innerWidth&&focusedBounds.bottom<=innerHeight,
      focusKept:document.activeElement===proxy,resize:r.toJSON()};
  },{focus,resize});
  console.log(JSON.stringify({viewport:"320x568",scenario:"oversized stroke resize and keyboard focus",...result}));
  assert(result.oversized&&result.dockClear&&result.resizeHittable&&result.proxyClickThrough&&result.focusClipped&&result.focusKept);
  await shot("320x568-oversized-stroke-focus");
}
