// Fictional accounts and scenes. Private storage here is same-origin fixture state;
// token/role isolation is verified separately by the local Auth/Firestore suite.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { space, port=19641, evidence } = personalOptions;
const task=await taskSpace(space), actor=task.page("p1"), observer=task.page("p2");
const base="http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?preferences=1&preferenceRoom="+randomUUID()+"&room="+randomUUID();
const prefs="Minhas preferências da mesa";
const popup='loc=role:dialog[name="'+prefs+'"]';
const toggle='loc=role:switch[name="Mostrar botões de ações nos objetos"]';
const extra='button[aria-label="Extras da mesa"]';
const image='[data-art-select-key="image:parchment"]';
const marker='[data-scene-marker-id="note"]';
const markerButton=marker+' [data-scene-marker-surface]';
const dock='[data-tabletop-zone="selection"]';
const imageMenu='[data-map-art-options][aria-label="Opções da imagem"]';
const markerMenu='button[data-canvas-menu-button="hud"][aria-label^="Abrir ações: Anotação"]';
const wait=(page,fn,arg)=>page.waitForFunction(fn,arg,{timeout:9500});
if(evidence)await mkdir(evidence,{recursive:true});
const shot=async(page,file)=>{if(evidence)await page.screenshot({path:evidence+"/"+file+".png"});};
async function metrics(page,w,h,touch=false){
  await page.cdp("Emulation.setDeviceMetricsOverride",{width:w,height:h,mobile:touch,deviceScaleFactor:1});
  await page.cdp("Emulation.setTouchEmulationEnabled",{enabled:touch});
}
async function open(page,touch=false){
  await page.cdp("Page.bringToFront",{});
  await page.waitForSelector(extra);
  if(touch)await tap(page,extra);
  else{await page.focus(extra);await page.keyboard.press("Enter");}
  const link='loc=role:menuitem[name="'+prefs+'"]';
  await page.waitForSelector(link);
  if(touch){
    const pos=await page.evaluate(label=>{
      const node=[...document.querySelectorAll('[role="menuitem"]')].find(e=>e.textContent.trim()===label);
      const box=node?.getBoundingClientRect();
      if(!box)throw Error("No preference item");
      const x=box.x+box.width/2,y=box.y+box.height/2;
      if(!node.contains(document.elementFromPoint(x,y)))throw Error("Preference item covered");
      return {x,y};
    },prefs);
    await page.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[pos]});
    await page.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  }else await page.click(link,{label:"Open personal tabletop preferences"});
  await wait(page,()=>document.querySelector('[role="dialog"] [role="switch"]')?.disabled===false);
}
async function close(page){
  await page.keyboard.press("Escape");
  await page.waitForSelector(popup,{state:"hidden"});
  await wait(page,sel=>document.activeElement?.matches(sel),extra);
}
const state=page=>page.evaluate(()=>({checked:document.querySelector('[role="dialog"] [role="switch"]')?.checked,
  disabled:document.querySelector('[role="dialog"] [role="switch"]')?.disabled,
  writes:window.mesaRegression.preferenceWrites, sceneWrites:window.mesaRegression.artWrites.length+window.mesaRegression.writes.length}));
const point=(page,sel)=>page.evaluate(sel=>{
  const e=document.querySelector(sel),r=e?.getBoundingClientRect();
  if(!r)throw Error("Missing "+sel);
  for(let y=r.top+5;y<r.bottom;y+=8)for(let x=r.left+5;x<r.right;x+=9){
    if(e.contains(document.elementFromPoint(x,y)))return{x,y};
  }
  throw Error("No exposed point for "+sel);
},sel);
async function mouse(page,sel,button="left"){
  const p=await point(page,sel);await page.mouse.click(p.x,p.y,{button,label:"Interact with tabletop object"});
}
async function tap(page,sel){
  const p=await point(page,sel);
  await page.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[p]});
  await page.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
}
for(const page of [actor,observer])await metrics(page,1440,900);
await actor.goto(base);
await observer.goto(base+"&role=player");
await open(actor);
assert.equal((await state(actor)).checked,false);
await shot(actor,"1440-personal-default-off");
await close(actor);
await mouse(actor,image);
await actor.waitForSelector(dock+" "+imageMenu);
assert.equal(await actor.evaluate(({dock,menu})=>[...document.querySelectorAll(menu)].filter(el=>el.getBoundingClientRect().width>=40&&!el.closest(dock)).length,{dock,menu:imageMenu}),0);
const imageKeyboard='button[aria-label="Selecionar e mover imagem"]';
await actor.waitForSelector(imageKeyboard);
await actor.focus(imageKeyboard);await actor.keyboard.press("Shift+F10");
await actor.waitForSelector('[role="menu"]');
await actor.keyboard.press("Escape");
await actor.waitForSelector('[role="menu"]',{state:"hidden"});
await mouse(actor,markerButton);
await actor.waitForSelector(dock+" "+markerMenu);
assert.equal(await actor.evaluate(({marker,menu})=>!!document.querySelector(marker+" "+menu),{marker,menu:markerMenu}),false);
await mouse(actor,markerButton,"right");
await actor.waitForSelector('[role="menu"]');
await actor.keyboard.press("Escape");
await actor.waitForSelector('[role="menu"]',{state:"hidden"});
console.log(JSON.stringify({scenario:"default off alternate access", imageKeyboardMenu:true, sceneMarkerContextMenu:true,
  artDock:true, markerDock:true, sceneWrites:(await state(actor)).sceneWrites}));

await open(actor);
await actor.evaluate(()=>window.mesaRegression.hold("write"));
await actor.focus(toggle); await actor.keyboard.press("Space");
await wait(actor,()=>window.mesaRegression.pending("write")===1);
assert.equal((await state(actor)).checked,true);
assert.equal((await state(actor)).disabled,true);
await open(observer);
assert.equal((await state(observer)).checked,false);
assert.equal((await state(observer)).writes.length,0);
await actor.evaluate(()=>window.mesaRegression.release("write"));
await wait(actor,()=>document.querySelector('[role="dialog"] [role="switch"]')?.disabled===false);
assert.equal((await state(actor)).checked,true);
await close(actor);
await mouse(actor,image);
await actor.waitForSelector('[data-map-art-object="image"] [data-canvas-menu-button="object"]');
assert.equal(await actor.evaluate(({dock,menu})=>!!document.querySelector(dock+" "+menu),{dock,menu:imageMenu}),true);
await shot(actor,"1440-object-button-enabled");
assert.equal((await state(observer)).checked,false);
await actor.goto(base+"&prefsTable=alternate");
await open(actor);
assert.equal((await state(actor)).checked,true);
assert.equal(await actor.evaluate(()=>document.querySelector("[data-map-table]").dataset.mapTable),"mesa-regression-alternate");
await actor.reload();
await open(actor);
assert.equal((await state(actor)).checked,true);
console.log(JSON.stringify({scenario:"account and table isolation", optimisticBeforeCommit:true,persistedAcrossTables:true,reloaded:true,
  otherAccountUnchanged:true,fixtureOnly:true, editingNotGranted:await observer.evaluate(()=>!document.querySelector('[data-art-tool="draw"]'))}));

await actor.evaluate(()=>{window.mesaRegression.failPreferenceWrite=true;});
await actor.focus(toggle);await actor.keyboard.press("Space");
await actor.waitForSelector('[role="dialog"] [role="alert"]');
assert.equal((await state(actor)).checked,true);
assert.equal((await state(actor)).disabled,false);
assert.deepEqual((await state(actor)).writes,[false]);
assert.equal((await state(actor)).sceneWrites,0);
await actor.click('loc=role:button[name="Buscar preferências novamente"]',{label:"Recover confirmed preference"});
await wait(actor,()=>!document.querySelector('[role="dialog"] [role="alert"]'));
assert.equal((await state(actor)).checked,true);
await actor.evaluate(()=>{window.mesaRegression.failPreferenceWrite=false;});
await actor.focus(toggle);await actor.keyboard.press("Space");
await wait(actor,()=>document.querySelector('[role="dialog"] [role="switch"]')?.disabled===false);
assert.equal((await state(actor)).checked,false);
await close(actor);
await metrics(actor,390,844,true);
await actor.goto(base+"&prefsTable=alternate");
await actor.cdp("Page.bringToFront",{});
await wait(actor,()=>window.mesaRegression.preferenceReads>0);
await actor.waitForSelector(image);
await tap(actor,image);
await actor.waitForSelector(dock+" "+imageMenu);
await tap(actor,dock+" "+imageMenu);
await actor.waitForSelector('[role="menu"]');
assert.equal((await state(actor)).sceneWrites,0);
await shot(actor,"390-off-uses-dock-menu");
console.log(JSON.stringify({scenario:"network and mobile fallback",failedSaveRolledBack:true, readRecovered:true,
  touchSelectAndOpenDockMenu:true, sceneWrites:0,viewport:"390x844", touch:"CDP"}));

await actor.keyboard.press("Escape");
await actor.waitForSelector('[role="menu"]',{state:"hidden"});
await open(actor,true);
const accessible=await actor.evaluate(()=>{
  const control=document.querySelector('[role="dialog"] [role="switch"]');
  const label=document.getElementById(control.getAttribute("aria-labelledby"))?.textContent;
  const details=document.getElementById(control.getAttribute("aria-describedby"))?.textContent;
  return {label, explained:details?.includes("botão direito"), focusable:!control.disabled};
});
assert.equal(accessible.label,"Mostrar botões de ações nos objetos");
assert.ok(accessible.explained&&accessible.focusable);
await wait(actor,()=>{
  const input=document.querySelector('[role="dialog"] [role="switch"]'),r=input?.getBoundingClientRect();
  return innerWidth===390&&r&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&
    document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===input;
});
await tap(actor,'[role="dialog"] label:has([role="switch"])');
await wait(actor,()=>{const input=document.querySelector('[role="dialog"] [role="switch"]');return input?.checked&&!input.disabled;});
assert.deepEqual((await state(actor)).writes,[true]);
await shot(actor,"390-personal-switch-on");
console.log(JSON.stringify({scenario:"accessible touch preference control", switchRole:true, ...accessible,
  changedByTap:true, onePreferenceWrite:true, viewport:"390x844"}));
