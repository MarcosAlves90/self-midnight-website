// Live browser input on the synthetic board, never a production tabletop.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { space, port=19642, evidence } = contextMenuOptions;
const task=await taskSpace(space), p=task.page("p1");
const base="http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?contextMenus=1&noteOverflow=1&preferences=1&positionControls=1&room="+randomUUID()+"&preferenceRoom="+randomUUID();
const menu='[data-canvas-context-menu]';
const hud='[data-tabletop-zone="selection"] [data-canvas-menu-button="hud"]';
const fixtures=[
  ["token",'[data-encounter-participant-id="lead"]','[data-encounter-participant-id="lead"]',"Mestre"],
  ["image",'[data-art-select-key="image:parchment"]','[data-map-art-object="image"] [data-map-art-select-control]',"Mestre"],
  ["stroke",'[data-art-select-key="stroke:ink"]','[data-map-art-object="stroke"] [data-map-art-select-control]',"Mestre"],
  ["text",'[data-art-select-key="text:caption"]','[data-map-art-object="text"] [data-map-art-select-control]',"Editar texto"],
  ["note",'[data-scene-marker-id="note"] [data-scene-marker-surface]','[data-scene-marker-id="note"] [data-scene-marker-surface]',"Ver anotação completa"],
  ["mount",'[data-scene-marker-id="bike"] [data-scene-marker-surface]','[data-scene-marker-id="bike"] [data-scene-marker-surface]',"Ver montaria"],
  ["remote",'[data-remote-vehicle-id="lead"]','[data-remote-vehicle-id="lead"]',"Mestre"],
  ["group",'[data-canvas-group="synthetic-group"] button[aria-pressed]','[data-canvas-group="synthetic-group"] button[aria-pressed]',"Desagrupar"],
];
if(evidence)await mkdir(evidence,{recursive:true});
const shot=async(name)=>{if(evidence)await p.screenshot({path:evidence+"/"+name+".png"});};
const point=(p,sel)=>p.evaluate(sel=>{
  const e=typeof sel==="string"?document.querySelector(sel):null,r=e?.getBoundingClientRect();
  if(!r)throw Error("Missing "+sel);
  const center={x:r.x+r.width/2,y:r.y+r.height/2};
  if(e.contains(document.elementFromPoint(center.x,center.y)))return center;
  for(let y=Math.max(3,r.top+1);y<Math.min(innerHeight-3,r.bottom);y+=2){
    for(let x=Math.max(3,r.left+1);x<Math.min(innerWidth-3,r.right);x+=2){
      if(e.contains(document.elementFromPoint(x,y)))return{x,y};
    }
  }
  throw Error("Not exposed: "+sel);
},sel);
async function right(sel){
  const {x,y}=await point(p,sel);
  await p.mouse.click(x,y,{button:"right",label:"Open placed object menu"});
  return {x,y};
}
// Reuse a CDP contact ID only while that contact is down. Chromium can
// coalesce a later touchStart with the preceding contact if IDs are recycled.
let nextContactId=10;
const currentContacts=new Map();
async function touch(type,touchPoints){
  const points=touchPoints.map(({id,...rest})=>{
    if(!currentContacts.has(id))currentContacts.set(id,nextContactId++);
    return {...rest,id:currentContacts.get(id)};
  });
  await p.cdp("Input.dispatchTouchEvent",{type,touchPoints:points});
  if(type==="touchEnd"||type==="touchCancel")currentContacts.clear();
}
async function actions(){
  try { await p.waitForSelector(menu,{timeout:5000}); } catch (err) {
    console.error("Missing menu", await p.evaluate(()=>({active:document.activeElement?.outerHTML.slice(0,260), hud:[...document.querySelectorAll("[data-canvas-menu-button]")].map(e=>e.getAttribute("aria-label")), recent:window.lastMenuInput?.slice(-20)})));
    throw err;
  }
  await p.waitForFunction(s=>{
    const r=document.querySelector(s)?.getBoundingClientRect();
    return r&&r.width>=150&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1;
  },menu,{timeout:5000});
  return p.evaluate(s=>{
    const roots=document.querySelectorAll(s);
    if(roots.length!==1)throw Error("Multiple menu owners");
    if(!roots[0].getAttribute("aria-label"))throw Error("The menu has no accessible name");
    return [...roots[0].querySelectorAll('[role="menuitem"]')].map(e=>e.textContent.trim());
  },menu);
}
const dock='[data-tabletop-zone="selection"]';
async function toolbar(hasPosition, verifyHit=false) {
  await p.waitForSelector(dock+" [data-canvas-selection-toolbar]");
  const data=await p.evaluate(({dock,verifyHit})=>{
    const root=document.querySelector(dock);
    const row=root.querySelector("[data-canvas-selection-toolbar]");
    const controls=[...row.querySelectorAll("button")].map(b=>{
      const r=b.getBoundingClientRect();
      return {position:b.hasAttribute("data-canvas-position-trigger"),top:r.top,x:r.x,width:r.width,
        fits:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,
        hittable:!verifyHit||b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
    });
    const box=row.getBoundingClientRect();
    const label=row.querySelector("span[title]")?.title;
    return {children:root.children.length,height:root.getBoundingClientRect().height,controls,label,
      fullName:row.getAttribute("aria-label"),fits:box.left>=0&&box.right<=innerWidth};
  },{dock,verifyHit});
  assert.equal(data.children,1);
  assert.equal(data.height,46);
  assert.ok(data.label&&data.fullName.includes(data.label));
  assert.ok(data.fits);
  assert.deepEqual(data.controls.map(c=>c.position),hasPosition?[true,false]:[false]);
  assert.ok(data.controls.every(c=>c.width>=44&&c.top===data.controls[0].top&&c.fits&&c.hittable));
  if(hasPosition)assert.ok(data.controls[0].x<data.controls[1].x);
}

const anchorOf=selector=>p.evaluate(s=>{
  const r=document.querySelector(s).getBoundingClientRect();
  return {x:r.left,y:r.bottom};
},selector);

async function anchored(kind, point) {
  const bounds=await p.evaluate(s=>{
    const el=document.querySelector(s);
    // Radix animates the menu itself. Measure its positioned wrapper instead
    // of making the anchor assertion depend on an animation frame.
    const r=el.closest("[data-radix-popper-content-wrapper]").getBoundingClientRect();
    return {origin:el.dataset.canvasMenuOrigin,side:el.dataset.side,left:r.left,right:r.right,top:r.top,bottom:r.bottom,
      menuWidth:el.offsetWidth,width:innerWidth,height:innerHeight};
  },menu);
  assert.equal(bounds.origin,kind);
  // Menus shift inward horizontally and can flip when the requested side lacks room.
  assert.ok(point.x>=bounds.left-3&&point.x<=bounds.right+9,JSON.stringify({kind,point,bounds}));
  const clampX=Math.max(8,Math.min(point.x,bounds.width-8-bounds.menuWidth));
  assert.ok(Math.abs(bounds.left-clampX)<=3,JSON.stringify({kind,point,bounds}));
  const anchorEdge=bounds.side==="top"?bounds.bottom:bounds.top;
  const offset=bounds.side==="top"?point.y-anchorEdge:anchorEdge-point.y;
  assert.ok(offset>=-1&&offset<=9,JSON.stringify({kind,point,bounds}));
}
async function close(focus){
  await p.keyboard.press("Escape");
  await p.waitForSelector(menu,{state:"hidden",timeout:5000});
  if(focus) await p.waitForFunction(s=>document.activeElement?.matches(s),focus,{timeout:5000});
}
async function openBoard(width,height,touchDevice=false,query=""){
  await p.cdp("Emulation.setDeviceMetricsOverride",{width,height,mobile:touchDevice,deviceScaleFactor:1});
  await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:touchDevice});
  await p.cdp("Page.bringToFront",{});
  await p.goto(base+query);
  await p.waitForFunction(({width,height})=>innerWidth===width&&innerHeight===height&&window.mesaRegression?.preferenceReads>0&&window.mesaRegression.layerReads>0,{width,height},{timeout:9500});
  await p.waitForSelector('[data-canvas-group="synthetic-group"]');
  await p.evaluate(()=>{
    window.lastMenuInput=[];
    const log=(entry)=>{window.lastMenuInput.push({at:Math.round(performance.now()),...entry});};
    for(const t of ["pointerdown","pointerup","pointercancel","lostpointercapture","contextmenu","keydown","click","focusin"])window.addEventListener(t,e=>log({type:t,key:e.key,elem:e.target?.closest("button")?.getAttribute("aria-label"),x:e.clientX,y:e.clientY,id:e.pointerId}),true);
    let previous;
    new MutationObserver(()=>{
      const next=document.querySelector('[data-canvas-context-menu]')?.textContent;
      if(next!==previous){previous=next;log({type:"menu",next});}
    }).observe(document.body,{subtree:true,childList:true});
  });
  await p.waitForFunction(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))),undefined,{timeout:5000});
}
const writes=()=>p.evaluate(()=>window.mesaRegression.writes.length+window.mesaRegression.artWrites.length+
  window.mesaRegression.groupWrites.length+window.mesaRegression.layerWrites.length);
await openBoard(1440,900);
for(const [kind,surface,keyTarget,required] of fixtures){
  const pointer=await right(surface);
  const byMouse=await actions();
  await anchored("context",pointer);
  await toolbar(kind!=="group");
  assert.ok(byMouse.some(a=>a.includes(required)),kind+" has wrong actions: "+byMouse);
  assert.equal(await p.evaluate(s=>document.querySelectorAll(s).length,hud),1);
  assert.equal(await p.evaluate(()=>document.querySelectorAll('[data-canvas-menu-button="object"]').length),0);
  if(["token","image","stroke","note"].includes(kind))await shot("1440-"+kind+"-right-click");
  await close(keyTarget);
  await p.focus(keyTarget);
  const keyboardAnchor=await anchorOf(keyTarget);
  await p.keyboard.press("Shift+F10");
  assert.deepEqual(await actions(),byMouse,kind+" keyboard action parity");
  await anchored("keyboard",keyboardAnchor);
  await close(keyTarget);
  await p.focus(hud);
  const hudAnchor=await anchorOf(hud);
  await p.keyboard.press("Enter");
  assert.deepEqual(await actions(),byMouse,kind+" HUD action parity");
  await anchored("button",hudAnchor);
  if(["image","stroke","note"].includes(kind))await shot("1440-"+kind+"-hud");
  await close(hud);
  console.log(JSON.stringify({kind,viewport:"1440x900",mouse:true,keyboard:true,hud:true,restoredFocus:true,actions:byMouse}));
}
assert.equal(await writes(),0);
// After an owner handoff, the old dismissal must not refocus its trigger.
await right(fixtures[0][1]);await actions();
await right(fixtures[3][1]);assert.ok((await actions()).includes("Editar texto"));
await p.click('loc=role:menuitem[name="Editar texto"]',{label:"Edit selected text inline"});
await p.waitForSelector('[data-map-text-editor] textarea');
assert.equal(await p.evaluate(()=>document.activeElement.matches('[data-map-text-editor] textarea')),true);
await right(fixtures[0][1]);
assert.equal(await p.evaluate(s=>document.querySelectorAll(s).length,menu),0);
await p.focus('[data-map-text-editor] textarea');
await p.keyboard.press("Escape");
await p.waitForSelector('[data-map-text-editor]',{state:"hidden"});
assert.equal(await writes(),0);
console.log(JSON.stringify({scenario:"owner handoff and editing",singleMenu:true,editorHasFocus:true,blockedWhileEditing:true,writes:0}));
// Opt-in buttons are controls, not group member hits.
await openBoard(1440,900,false,"&contextGroupMarkers=1&contextPreferenceOn=1");
const remoteSurface=fixtures[6][1];
await right(remoteSurface);await actions();await close(remoteSurface);
await p.waitForSelector('[data-canvas-menu-button="object"][aria-label="Mais ações do veículo"]');
for(const [markerId,fixture] of [["note",fixtures[4]],["bike",fixtures[5]]]){
  const [,surface,focus]=fixture;
  await right(surface);
  const direct=await actions();
  await close(focus);
  const embedded='[data-scene-marker-id="'+markerId+'"] [data-canvas-menu-button="object"]';
  await p.waitForSelector(embedded);
  const visible=await p.evaluate(s=>({remotePressed:document.querySelector(s)?.getAttribute("aria-pressed"),
    objects:document.querySelectorAll('[data-canvas-menu-button="object"]').length}),remoteSurface);
  assert.deepEqual(visible,{remotePressed:"false",objects:1});
  const pos=await point(p,embedded);
  await p.mouse.click(pos.x,pos.y,{label:"Open grouped marker actions"});
  assert.deepEqual(await actions(),direct);
  await close(embedded);
  const member=await point(p,surface);
  await p.mouse.click(member.x,member.y,{label:"Select group from member"});
  await p.waitForFunction(()=>document.querySelector('[data-canvas-group] button[aria-pressed]')?.getAttribute("aria-pressed")==="true",undefined,{timeout:5500});
  assert.equal(await p.evaluate(s=>document.querySelectorAll(s).length,menu),0);
}
assert.equal(await writes(),0);
console.log(JSON.stringify({scenario:"opt-in grouped marker and remote-to-art handoff",noteAndMountButtons:true,ordinaryClickSelectsGroup:true,oneActiveEllipsis:true,writes:0}));

// Explicitly hit an SVG child; focus belongs to the enclosing button, not body.
const groupButton=fixtures[7][2], groupSvg=groupButton+" svg";
await p.evaluate(s=>{document.querySelector(s).style.pointerEvents="auto";},groupSvg);
await right(groupSvg);
assert.deepEqual(await actions(),["Desagrupar"]);
await close(groupButton);
console.log(JSON.stringify({scenario:"SVG child",mouse:true,restoredExactButton:true}));

// A player can select and read the scene note but not change it.
await openBoard(1440,900,false,"&role=player");
const noteButton=fixtures[4][1];
const noteClick=await point(p,noteButton);
await p.mouse.click(noteClick.x,noteClick.y,{label:"Select read only note"});
await p.waitForSelector(hud);
await toolbar(false);
assert.equal(await p.evaluate(()=>document.querySelectorAll('[data-canvas-menu-button="hud"]').length),1);
assert.equal(await p.evaluate(()=>document.querySelectorAll("[data-canvas-position-trigger]").length),0);
await p.focus(hud);
await p.keyboard.press("Enter");
assert.deepEqual(await actions(),["Ver anotação completa"]);
await close(hud);
await right(noteButton);
assert.deepEqual(await actions(),["Ver anotação completa"]);
await close(noteButton);
await right(fixtures[1][1]);
assert.equal(await p.evaluate(s=>document.querySelectorAll(s).length,menu),0);
assert.equal(await writes(),0);
console.log(JSON.stringify({scenario:"player role",readNoteOnly:true,visibleHud:true,noArtMenuForPlayer:true,writes:0}));

await openBoard(390,844,true,"&role=player");
const readNote=await point(p,noteButton);
await touch("touchStart",[{...readNote,id:1}]);await touch("touchEnd",[]);
await p.waitForSelector(hud);
const readHud=await point(p,hud);
await touch("touchStart",[{...readHud,id:1}]);await touch("touchEnd",[]);
assert.deepEqual(await actions(),["Ver anotação completa"]);
await close(hud);
const longNote=await point(p,noteButton);
await touch("touchStart",[{...longNote,id:1}]);
assert.deepEqual(await actions(),["Ver anotação completa"]);
await touch("touchEnd",[]);
assert.deepEqual(await actions(),["Ver anotação completa"]);
await shot("390-player-note-actions");
await close(noteButton);
assert.equal(await writes(),0);
console.log(JSON.stringify({scenario:"player note touch",tapShowsHud:true,hudAndHoldParity:true,readOnly:true,writes:0}));
await openBoard(390,844,true);
for(const [kind,surface,required] of [fixtures[1],fixtures[4],fixtures[7]].map(([k,s,,r])=>[k,s,k==="image"?"Travar posição":r])){
  const pos=await point(p,surface);
  await touch("touchStart",[{...pos,id:1}]);
  const held=await actions();await anchored("hold",pos);await toolbar(kind!=="group");assert.ok(held.some(a=>a.includes(required)),kind+": "+held);
  await touch("touchEnd",[]);
  assert.deepEqual(await actions(),held,kind+" menu survives releasing a held touch");
  if(kind==="image")await shot("390-image-touch-hold");
  await close();
  const hudPoint=await point(p,hud);
  const hudAnchor=await anchorOf(hud);
  await touch("touchStart",[{...hudPoint,id:2}]);
  await touch("touchEnd",[]);
  assert.deepEqual(await actions(),held,kind+" mobile HUD does not depend on long press");
  await anchored("button",hudAnchor);
  await close(hud);
  console.log(JSON.stringify({kind,viewport:"390x844",touch:"CDP",holdActions:held,hudParity:true,touchReleasePreservesMenu:true}));
}
const groupedMember='[data-encounter-participant-id="group-a"]';
const member=await point(p,groupedMember);
await touch("touchStart",[{...member,id:2}]);
assert.ok((await actions()).some(a=>a.includes("Travar posição")));
await touch("touchEnd",[]);
assert.ok((await actions()).some(a=>a.includes("Travar posição")));
await shot("390-grouped-member-actions");
await close(groupedMember);
// The ordinary tap on that member must still select the group, not the token.
const groupTap=await point(p,groupedMember);
await touch("touchStart",[{...groupTap,id:2}]);await touch("touchEnd",[]);
await p.waitForFunction(s=>document.querySelector(s)?.getAttribute("aria-pressed")==="true",groupButton,{timeout:5500})
  .catch(async error=>{
    console.error("Ordinary member tap did not select the group",await p.evaluate(({x,y})=>({
      hit:document.elementFromPoint(x,y)?.outerHTML.slice(0,220),
      input:window.lastMenuInput.slice(-18),
      toolbar:[...document.querySelectorAll("[data-canvas-selection-toolbar]")].map(el=>el.getAttribute("aria-label")),
    }),groupTap));
    throw error;
  });
const toggle='[data-tabletop-group-controls] button[aria-pressed]';
const togglePoint=await point(p,toggle);
await touch("touchStart",[{...togglePoint,id:2}]);await touch("touchEnd",[]);
await p.waitForFunction(s=>document.querySelector(s)?.getAttribute("aria-pressed")==="true",toggle,{timeout:5500});
const image=await point(p,fixtures[1][1]);
await touch("touchStart",[{...image,id:2}]);
assert.ok((await actions()).some(a=>a.includes("Travar posição")));
await touch("touchEnd",[]);
assert.ok((await actions()).some(a=>a.includes("Travar posição")));
await close();
assert.equal(await p.evaluate(()=>document.querySelectorAll("[data-group-member-selected]").length),0);
const disarm=await point(p,toggle);
await touch("touchStart",[{...disarm,id:2}]);await touch("touchEnd",[]);
await p.waitForFunction(s=>document.querySelector(s)?.getAttribute("aria-pressed")==="false",toggle,{timeout:5500});
await p.evaluate(s=>{document.querySelector(s).style.pointerEvents="auto";},groupSvg);
const icon=await point(p,groupSvg);
await touch("touchStart",[{...icon,id:2}]);
assert.deepEqual(await actions(),["Desagrupar"]);
await touch("touchEnd",[]);
await close(groupButton);
assert.equal(await writes(),0);
console.log(JSON.stringify({scenario:"group arbitration",heldMemberGetsOwnActions:true,normalTapSelectsGroup:true,
  armedHoldOpensWithoutPickingOrDragging:true,svgTouchRestoresButton:true,writes:0}));
assert.equal(await writes(),0);
const start=await point(p,fixtures[1][1]);
await touch("touchStart",[{...start,id:3}]);
await touch("touchMove",[{x:start.x+12,y:start.y,id:3}]);
await p.waitForTimeout(650);
assert.equal(await p.evaluate(s=>document.querySelectorAll(s).length,menu),0);
await touch("touchCancel",[]);
assert.equal(await writes(),0);
const p2={x:Math.max(15,start.x-55),y:start.y+30,id:4};
await touch("touchStart",[{...start,id:3}]);
await touch("touchStart",[{...start,id:3},p2]);
await p.waitForTimeout(650);
assert.equal(await p.evaluate(s=>document.querySelectorAll(s).length,menu),0);
await touch("touchCancel",[]);
assert.equal(await writes(),0);
console.log(JSON.stringify({scenario:"competing gestures",stationaryHoldOpens:true,dragDoesNotOpen:true,pinchDoesNotOpen:true,sceneWrites:0}));


await openBoard(844,390,true);
const landscape=await point(p,fixtures[1][1]);
await touch("touchStart",[{...landscape,id:5}]);
assert.ok((await actions()).some(a=>a.includes("Mestre")));
await anchored("hold",landscape);
await toolbar(true);
await touch("touchEnd",[]);
await shot("844-image-touch-hold");
await close();
assert.equal(await writes(),0);
console.log(JSON.stringify({scenario:"landscape",viewport:"844x390",touch:"CDP",menuInBounds:true,writes:0}));
await openBoard(844,390,true,"&contextGroupMarkers=1&contextPreferenceOn=1");
const mountSurface=fixtures[5][1];
const heldMount=await point(p,mountSurface);
await touch("touchStart",[{...heldMount,id:6}]);
const mountActions=await actions();
assert.ok(mountActions.includes("Ver montaria"));
await touch("touchEnd",[]);
await close(mountSurface);
const mountEmbedded='[data-scene-marker-id="bike"] [data-canvas-menu-button="object"]';
const mountActionPoint=await point(p,mountEmbedded);
await touch("touchStart",[{...mountActionPoint,id:6}]);await touch("touchEnd",[]);
assert.deepEqual(await actions(),mountActions);
await shot("844-grouped-mount-embedded-actions");
await close(mountEmbedded);
const ordinaryMount=await point(p,mountSurface);
await touch("touchStart",[{...ordinaryMount,id:6}]);await touch("touchEnd",[]);
await p.waitForFunction(s=>document.querySelector(s)?.getAttribute("aria-pressed")==="true",groupButton,{timeout:5500})
  .catch(async error=>{
    console.error("Ordinary member tap did not select the group",await p.evaluate(({x,y})=>({
      hit:document.elementFromPoint(x,y)?.outerHTML.slice(0,220),
      input:window.lastMenuInput.slice(-18),
      toolbar:[...document.querySelectorAll("[data-canvas-selection-toolbar]")].map(el=>el.getAttribute("aria-label")),
    }),ordinaryMount));
    throw error;
  });
assert.equal(await writes(),0);
console.log(JSON.stringify({scenario:"opt-in grouped mount touch",holdAndEmbeddedParity:true,normalTapSelectsGroup:true,writes:0}));


// Scene objects use the participant renderer, but keep their own display name
// and GM actions. A Create effect object and locked art must not get a precision slot.
await openBoard(1440,900,false,"&layerList=1");
const sceneObject='[data-encounter-participant-id="created-object"]';
const scenePoint=await right(sceneObject);
const sceneActions=await actions();
assert.ok(sceneActions.some(a=>a.includes("Mestre")));
await anchored("context",scenePoint);
await toolbar(false);
assert.equal(await p.evaluate(()=>document.querySelector("[data-canvas-selection-toolbar] span[title]").title),"Barreira visível");
await close(sceneObject);
await p.focus(hud);
const sceneHud=await anchorOf(hud);
await p.keyboard.press("Enter");
assert.deepEqual(await actions(),sceneActions);
await anchored("button",sceneHud);
await close(hud);
assert.equal(await writes(),0);

await openBoard(320,720,true,"&indicators=1");
const lockedPoint=await point(p,fixtures[1][1]);
await touch("touchStart",[{...lockedPoint,id:7}]);
assert.ok((await actions()).some(a=>a.includes("Destravar posição")));
await anchored("hold",lockedPoint);
await toolbar(false);
await touch("touchEnd",[]);
await close();
await shot("320-locked-image-actions");
assert.equal(await writes(),0);
console.log(JSON.stringify({scenario:"scene object and narrow locked artwork",objectName:true,menuParity:true,lockedNoMove:true,width:320,writes:0}));


// Switching tools must not reveal the previously selected token row while
// still rendering the marker row. Preserve the selected marker for Cursor.
for(const [index,name,embedded] of [
  [5,"Synthetic Bike","Mais ações: Synthetic Bike"],
  [6,"Synthetic Rover","Mais ações do veículo"],
]){
  await openBoard(1440,900,false,"&contextPreferenceOn=1");
  await right(fixtures[0][1]);await actions();await close(fixtures[0][2]);
  await right(fixtures[index][1]);await actions();await close(fixtures[index][2]);
  const embeddedSelector='[data-canvas-menu-button="object"][aria-label="'+embedded+'"]';
  await p.waitForSelector(embeddedSelector);
  for(const tool of ["draw","text","pointer"]){
    await p.click('[data-art-tool="'+tool+'"]',{label:"Activate "+tool+" with "+name+" selected"});
    await p.waitForFunction(t=>document.querySelector('[data-art-tool="'+t+'"]').getAttribute("aria-pressed")==="true",tool);
    assert.equal(await p.evaluate(()=>document.querySelectorAll("[data-canvas-selection-toolbar],[data-canvas-menu-button]").length),0,tool);
    await p.click('[data-art-tool="cursor"]',{label:"Return to Cursor"});
    await p.waitForSelector(dock+" [data-canvas-selection-toolbar]");
    await toolbar(true,true);
    assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll("[data-canvas-selection-toolbar]")].map(e=>e.getAttribute("aria-label"))),
      ["Peça selecionada: "+name]);
    await p.waitForSelector(embeddedSelector);
  }
  await shot("1440-restored-single-"+fixtures[index][0]+"-dock");
  assert.equal(await writes(),0);
  console.log(JSON.stringify({scenario:"cursor-tool-cursor",selected:name,tools:["draw","text","pointer"],controlsWhileTool:0,restoredDock:1,restoredPreference:true,writes:0}));
}

await openBoard(320,720,true);
const narrowImage=await point(p,fixtures[1][1]);
await touch("touchStart",[{...narrowImage,id:8}]);await touch("touchEnd",[]);
await toolbar(true,true);
await shot("320-unlocked-image-toolbar");
assert.equal(await writes(),0);
console.log(JSON.stringify({scenario:"unlocked two-control dock at 320px",bothButtonsVisibleAndHittable:true,writes:0}));
