// Local synthetic runs for a nonmodal scene mutation and the real drawer focus.
const {strict:assert}=await import("node:assert");
const {mkdir}=await import("node:fs/promises");
const {space,actor="p1",port,evidence,original=false}=sceneExitOptions;
const task=await taskSpace(space), p=task.page(actor);
assert.equal((await task.tabs()).find(tab=>tab.label===actor)?.openedBy,"agent");
if (evidence) await mkdir(evidence,{recursive:true});
const shot=name=>evidence&&p.screenshot({path:evidence+"/"+name+".png"});
const wait=(fn,arg)=>p.waitForFunction(fn,arg,{timeout:18000});
const app='[data-tabletop-zone="application"]', back=app+' button[aria-label="Voltar à lista de mesas"]';
const menu=app+' button[aria-label="Mostrar ou ocultar menu"]', note='[data-sticky-note="note"]';
const url=()=>"http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?immersiveNavigation=1&layerList=1&stickyNotes=1&room="+crypto.randomUUID();
async function open(width,height,mobile) {
  await p.cdp("Emulation.setDeviceMetricsOverride",{width,height,mobile,deviceScaleFactor:1});
  await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:mobile});
  await p.goto(url(),{timeout:65000});
  await p.cdp("Page.bringToFront",{});
  await p.waitForSelector(back);
}

await open(1440,900,false);
await p.click(note,{button:"right"});
await p.focus('loc=role:menuitem[name*="Mestre"]');
await p.keyboard.press("ArrowRight");
await p.evaluate(()=>window.mesaRegression.hold("write"));
await p.click('loc=role:menuitem[name*="Travar posição"]');
await wait(()=>window.mesaRegression.pending("write")===1);
await p.click(back);
if(original) {
  await p.waitForSelector('loc=role:heading[name="Mesas fictícias"]');
  await p.evaluate(()=>window.mesaRegression.release("write"));
} else {
  await p.waitForSelector('loc=role:alertdialog[name="Ainda há uma ação em andamento"]');
  await shot("lock-pending");
  await p.evaluate(()=>window.mesaRegression.release("write"));
  await wait(s=>document.querySelector(s)?.getAttribute("aria-label")?.includes("posição travada"),note);
  await p.click('loc=role:button[name="Continuar na mesa"]');
  await wait(s=>document.activeElement?.matches(s),back);
  await p.click(back);
  await p.waitForSelector('loc=role:heading[name="Mesas fictícias"]');
}
assert.equal((await p.evaluate(()=>window.mesaRegression.sceneWrites)).length,1);
console.log(JSON.stringify({scenario:"held-scene-position-lock",blockedUntilSettled:!original,sceneWrites:1}));

await open(390,844,true);
await p.focus(menu);
await p.keyboard.press("Enter");
await wait(s=>document.querySelector(s)?.getAttribute("aria-expanded")==="true",menu);
await p.keyboard.press("Escape");
await wait(s=>document.querySelector(s)?.getAttribute("aria-expanded")==="false",menu);
let drawerReturn = false;
try { await p.waitForFunction(s=>document.activeElement?.matches(s),menu,{timeout:2000}); drawerReturn=true; } catch {}
assert.equal(drawerReturn,!original);
console.log(JSON.stringify({scenario:"mobile-drawer-focus",drawerReturn,activeAfterDrawer:await p.evaluate(()=>document.activeElement?.tagName)}));
if(!original)await shot("mobile-drawer-focus-restored");
await p.click('button[aria-label="Texto"]');
await p.keyboard.press("Enter");
const field="[data-map-text-editor] textarea";
await wait(s=>document.activeElement?.matches(s),field);
await p.fill(field,"Rascunho em altura reduzida");
await p.cdp("Emulation.setDeviceMetricsOverride",{width:390,height:475,mobile:true,deviceScaleFactor:1});
await wait(({menu,back})=>innerHeight===475&&[menu,back].every(s=>{const el=document.querySelector(s),r=el?.getBoundingClientRect();return !!r&&r.bottom<innerHeight&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),{menu,back});
await p.click(back);
await p.waitForSelector('loc=role:alertdialog[name="Voltar sem salvar o rascunho?"]');
await p.click('loc=role:button[name="Continuar na mesa"]');
await wait(s=>document.activeElement?.matches(s),field);
assert.equal(await p.evaluate(()=>window.mesaRegression.textWrites.length),0);
if(!original)await shot("reduced-height-draft");
console.log(JSON.stringify({scenario:"reduced-viewport-draft",reducedHeight:475,controlsHittable:true,draftFocusRestored:true,noWrites:true}));
