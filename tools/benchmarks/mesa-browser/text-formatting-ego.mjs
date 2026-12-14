// Opt-in synthetic tabletop regression in Ego. Never use on a hosted table.
const {strict: assert}=await import("node:assert");
const {randomUUID}=await import("node:crypto");
const {mkdir}=await import("node:fs/promises");
const {space, port, evidence}=textFormattingOptions;
assert(Number.isInteger(space) && Number.isInteger(port));
const p=(await taskSpace(space)).page("p1");
if(evidence) await mkdir(evidence,{recursive:true});
await p.cdp("Page.bringToFront",{});
const form='[data-map-text-active]', field=form+' textarea';
const commands='[data-tabletop-zone="mobile-commands"]';
const bar='[data-tabletop-zone="text-formatting"]';
const panel='[data-tabletop-zone="text-property"]';
const context='[data-canvas-editing-context]';
const caption='[data-map-text-label="caption"]';
const note='[data-sticky-note="note"]';
const shot=name=>evidence && p.screenshot({path:evidence+"/"+name+".png"});
const w=(fn,arg)=>p.waitForFunction(fn,arg,{timeout:9000});
const metrics=async(width,height,mobile)=>{
 await p.cdp("Emulation.setDeviceMetricsOverride",{width,height,mobile,deviceScaleFactor:1});
 await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:mobile});
 await w(({width,height})=>innerWidth===width&&innerHeight===height,{width,height});
};
const tappable=(s)=>w(s=>{
 const e=document.querySelector(s); if (!e) return false; const r=e.getBoundingClientRect();
 return !e.disabled&&r.width>=43&&r.height>=43&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
},s);
async function tap(s){
 await tappable(s);
 const r=await p.evaluate(s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};},s);
 await p.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[r]});
 await p.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
}
const btn=name=>bar+' button[aria-label="'+name+'"]';
const count=()=>p.evaluate(()=>[window.mesaRegression.textWrites.length,window.mesaRegression.sceneWrites.length]);
const fresh=async()=>{
 await p.goto("http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?stickyNotes=1&layerList=1&artReload=1&room="+randomUUID(),{timeout:25000});
 await p.waitForSelector(note);
};
async function overlay(h,top=0){
 await p.evaluate(({h,top})=>{
   // Test only: keep the layout viewport fixed while shrinking the visible viewport,
   // the Android/iOS overlay model; CDP alone usually resizes both viewports.
   if (h===null) {
     delete visualViewport.height;
     delete visualViewport.offsetTop;
   } else {
     Object.defineProperty(visualViewport,"height",{value:h,configurable:true});
     Object.defineProperty(visualViewport,"offsetTop",{value:top,configurable:true});
   }
   visualViewport.dispatchEvent(new Event("resize"));
 },{h,top});
}
async function boxes(usable, withPanel=true){
 await w(({usable,withPanel,field,bar,context,panel,commands})=>{
  const f=document.querySelector(field)?.getBoundingClientRect(), b=document.querySelector(bar)?.getBoundingClientRect(),
   a=document.querySelector(context)?.getBoundingClientRect(), m=document.querySelector(panel)?.getBoundingClientRect();
  const overlap=(x,y)=>x.left<y.right&&x.right>y.left&&x.top<y.bottom&&x.bottom>y.top;
  return !!f&&!!b&&!!a&&(!withPanel||!!m)&&Math.abs(b.bottom-(usable-(visualViewport.height===innerHeight?12:8)))<=1&&
   !overlap(f,b)&&!overlap(f,a)&&(!m||(!overlap(f,m)&&!overlap(m,a)&&!overlap(m,b)))&&
   [f,b,a,...(m?[m]:[])].every(x=>x.left>=0&&x.right<=innerWidth&&x.top>=visualViewport.offsetTop&&x.bottom<=usable)&&!document.querySelector(commands);
 },{usable,withPanel,field,bar,context,panel,commands}).catch(async err=>{
   console.error("geometry failure",usable,await p.evaluate(s=>({v:[innerWidth,innerHeight,visualViewport.width,visualViewport.height,visualViewport.offsetTop,visualViewport.scale],
    elements:s.map(sel=>{const e=document.querySelector(sel);return e&&[e.getBoundingClientRect().toJSON(),getComputedStyle(e).getPropertyValue("--tabletop-keyboard-inset")];})}),[context,field,panel,bar,"[data-encounter-workspace]","[data-map-viewport]"]));
   throw err;
 });
 const out=await p.evaluate(({field,bar,context,panel})=>[context,field,panel,bar].map(s=>{
  const r=document.querySelector(s)?.getBoundingClientRect();return r&&[r.x,r.y,r.width,r.height].map(Math.round);
 }),{field,bar,context,panel});
 await tappable(btn("Salvar texto"));
 console.log({layout:out,visibleHeight:usable});
}
await metrics(390,844,true);
await fresh();
await p.dblclick(caption);
await p.waitForSelector(field);
await p.waitForSelector(context+'[data-canvas-editing-context="object"]');
assert.equal(await p.evaluate(context=>document.querySelector(context).querySelectorAll("button").length,context),0);
await p.fill(field,"Texto fictício para validar seleção");
await p.focus(btn("Opções: Cor do texto"));
await p.keyboard.press("Enter");
await p.waitForSelector(panel);
await w(panel=>document.querySelector(panel).contains(document.activeElement),panel);
await p.keyboard.press("Escape");
await w(s=>document.activeElement.matches(s),btn("Opções: Cor do texto"));
await p.focus(field);
await p.evaluate(s=>document.querySelector(s).setSelectionRange(2,8,"backward"),field);
const nativeSize = '[data-map-text-toolbar] select';
const rangeStillOwned = () => w(sel => {
  const active = document.querySelector(sel);
  return document.activeElement === active && active.selectionStart === 2 &&
    active.selectionEnd === 8 && active.selectionDirection === "backward";
},field);
const focusSize = async () => {
  await p.focus(nativeSize);
  await w(sel => document.activeElement?.matches(sel),nativeSize);
};
await tap(btn("Opções: Tamanho da fonte"));
await focusSize();
await tap(btn("Opções: Cor do texto"));
await rangeStillOwned();
await tap(btn("Opções: Tamanho da fonte"));
await focusSize();
await metrics(1440,900,false);
await p.waitForSelector(bar,{state:"hidden"});
await rangeStillOwned();
await focusSize();
await metrics(390,844,true);
await p.waitForSelector(bar);
await rangeStillOwned();
assert.deepEqual(await count(),[0,0]);
console.log({pointerPropertyFocusHandoff:true,focusedControlAcrossBothBreakpoints:true,rangePreserved:true,writes:0});
await tap(btn("Opções: Cor do texto"));
await p.waitForSelector(panel);
await boxes(844);
await shot("390-edits-color-no-keyboard");
await overlay(428);
await boxes(428);
await shot("390-edits-color-overlay");
await overlay(382,46);
await boxes(428);
await overlay(428);
await tap(panel+' input[aria-label="Violeta"]');
assert.deepEqual(await p.evaluate(s=>{const f=document.querySelector(s);return [document.activeElement===f,f.selectionStart,f.selectionEnd,f.selectionDirection,getComputedStyle(f).color];},field),[true,2,8,"backward","rgb(216, 180, 254)"]);
await tap(btn("Negrito"));
await tap(btn("Opções: Alinhamento do texto"));
await p.waitForSelector(panel+' button[aria-label="Centralizar"]');
await tap(panel+' button[aria-label="Centralizar"]');
assert.deepEqual(await count(),[0,0]);
await overlay(null);
await boxes(844);
await metrics(320,620,true);
await overlay(354);
await boxes(354);
await metrics(844,390,true);
await overlay(248);
await boxes(248);
await shot("844-short-overlay");
await overlay(null);
await metrics(1440,900,false);
await p.waitForSelector(bar,{state:"hidden"});
assert.deepEqual(await p.evaluate(s=>{const f=document.querySelector(s);return [document.activeElement===f,f.selectionStart,f.selectionEnd,f.selectionDirection];},field),[true,2,8,"backward"]);
await shot("1440-edit-context-anchored");
await metrics(390,844,true);
await tap(btn("Salvar texto"));
await p.waitForSelector(field,{state:"hidden"});
await p.waitForSelector(commands);
const saved=await p.evaluate(()=>window.mesaRegression.textWrites[0]);
assert.equal(saved.text,"Texto fictício para validar seleção");
assert.equal(saved.style.bold,true);assert.equal(saved.style.align,"center");assert.equal(saved.style.color,"#d8b4fe");
await fresh();
await p.dblclick(note);
await p.waitForSelector(field);
await p.fill(field,"Anotação fictícia");
const paper=btn("Opções: Cor da anotação");
await p.evaluate(s=>document.querySelector(s).scrollIntoView({block:"nearest",inline:"nearest"}),paper);
await tap(paper);
await tap(panel+' input[aria-label="Rosa"]');
const dims=btn("Opções: Tamanho da anotação");
await p.evaluate(s=>document.querySelector(s).scrollIntoView({block:"nearest",inline:"nearest"}),dims);
await tap(dims);
await p.selectOption('role:combobox[name="Tamanho da anotação"]',{label:"4 casas"});
assert.deepEqual(await count(),[0,0]);
await shot("390-note-size");
await tap(btn("Salvar anotação"));
await p.waitForSelector(field,{state:"hidden"});
const edited=await p.evaluate(()=>window.mesaRegression.sceneWrites[0]);
assert.equal(edited.style.size,4);assert.equal(edited.color,"pink");assert.equal(edited.text,"Anotação fictícia");
console.log({wholeObjectFormatting:true,focusAndBackwardSelection:true,singleWriteEach:true,transientGeometryOnly:true,keyboard:"visual viewport overlay simulated"});
