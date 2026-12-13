// Role and responsive coverage with fictional encounters, not production accounts.
const { strict: assert }=await import("node:assert");
const { mkdir }=await import("node:fs/promises");
const { randomUUID }=await import("node:crypto");
const { space, port=19711, evidence }=sidebarOptions;
const p=(await taskSpace(space)).page("p1");
if(evidence)await mkdir(evidence,{recursive:true});
const rail='[data-tabletop-zone="play"]';
const toggle=rail+' button[aria-label$="barra da mesa"]';
const tray='[data-tabletop-zone="pieces"]';
const activity=rail+' button[aria-label="Atividade"]';
const extras=rail+' button[aria-label="Extras da mesa"]';
const participants=rail+' button[aria-label="Participantes"]';
const viewport='[data-map-viewport]';
const labelQuery=(label)=>'loc=role:dialog[name="'+label+'"]';
const wait=(fn,arg)=>p.waitForFunction(fn,arg,{timeout:9000});
const settle=()=>wait(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
const shot=async(name)=>{if(evidence)await p.screenshot({path:evidence+"/"+name+".png"});};
const point=sel=>p.evaluate(sel=>{
  const el=document.querySelector(sel);
  if(!el)throw Error("Missing "+sel);
  const r=el.getBoundingClientRect(), x=r.x+r.width/2,y=r.y+r.height/2;
  if(!el.contains(document.elementFromPoint(x,y)))throw Error("Covered "+sel);
  return {x,y};
},sel);
let touchId=30;
async function activate(sel,input){
  if(input==="keyboard"){await p.focus(sel);await p.keyboard.press("Enter");return;}
  const pos=await point(sel);
  if(input==="mouse"){await p.mouse.click(pos.x,pos.y,{label:"Open tabletop sidebar control"});return;}
  await p.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{...pos,id:touchId++}]});
  await p.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
}
async function viewportSize(width,height,mobile){
  await p.cdp("Page.bringToFront",{});
  await p.cdp("Emulation.setDeviceMetricsOverride",{width,height,mobile,deviceScaleFactor:1});
  await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:mobile});
  await wait(({width,height})=>innerWidth===width&&innerHeight===height,{width,height});
}
async function open(width,height,input,role,combat,params=""){
  await viewportSize(width,height,input==="touch");
  await p.goto("http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?sidebar=1&preferences=1&preferenceRoom=play-sidebar&room="+randomUUID()+"&role="+role+(combat?"&sidebarCombat=1":"")+params,{timeout:26000});
  await wait(()=>window.mesaRegression?.paintedVersion>0&&window.mesaRegression?.layerReads>0);
  await p.waitForSelector(toggle);
  await settle();
}
const snapshot=()=>p.evaluate(({rail,viewport})=>{
  const node=document.querySelector(rail),board=document.querySelector(viewport);
  const phase=node.querySelector('[data-play-phase]');
  const cue=node.querySelector('[data-play-active-turn]');
  const frame=node.getBoundingClientRect();
  const buttons=[...node.querySelectorAll('button[aria-label]')].filter(e=>!e.getAttribute("aria-label").endsWith("barra da mesa"));
  const all=[...node.querySelectorAll('button[aria-label]')];
  const controls=[...document.querySelectorAll('[data-tabletop-zone="pieces"],[data-tabletop-zone="tools"]')].map(e=>e.getBoundingClientRect()).filter(r=>r.width>0);
  const b=board.getBoundingClientRect();
  return {phase:phase?.textContent,turn:cue?.textContent??null,ownTurn:!!node.querySelector('[data-own-turn="true"]'),
    labels:buttons.map(e=>e.getAttribute("aria-label")),visibleLabels:buttons.some(e=>[...e.querySelectorAll("span")].some(s=>s.textContent.trim()&&getComputedStyle(s).display!=="none"&&getComputedStyle(s).visibility!=="hidden"&&s.getBoundingClientRect().width>1&&!s.hasAttribute("aria-hidden"))||[...e.querySelectorAll("span")].some(s=>s.textContent.trim()==="Atividade"&&getComputedStyle(s).display!=="none")),
    sizes:all.map(e=>[e.getBoundingClientRect().width,e.getBoundingClientRect().height]),
    within:frame.top>=0&&frame.bottom<=innerHeight+1&&frame.left>=0&&frame.right<=innerWidth+1,
    overlaps:controls.some(c=>frame.left<c.right&&frame.right>c.left&&frame.top<c.bottom&&frame.bottom>c.top),
    identity:window.sideCheck?.board===board&&all.every((el,i)=>window.sideCheck?.buttons[i]===el),
    camera:[b.x,b.y,document.querySelector('[data-map-grid]')?.style.backgroundPosition],
    writes:window.mesaRegression.writes.length+window.mesaRegression.artWrites.length};
},{rail,viewport});
async function scanControls(){
  const n=await p.evaluate(rail=>[...document.querySelectorAll(rail+' button[aria-label]')].filter(e=>!e.disabled).length,rail);
  for(let i=0;i<n;i++){
    const hit=await p.evaluate(({rail,i})=>{
      const btn=[...document.querySelectorAll(rail+' button[aria-label]')].filter(e=>!e.disabled)[i];
      btn.focus();
      const box=btn.getBoundingClientRect();
      return document.activeElement===btn&&btn.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
    },{rail,i});
    assert.equal(hit,true,"visible and focusable sidebar control "+i);
  }
}
for(const [width,height,input,role,mode] of [
  [320,568,"touch","gm","scene"],[390,844,"touch","player","combat"],[844,390,"touch","gm","combat"],
  [768,1024,"keyboard","player","scene"],[1440,900,"mouse","gm","combat"],
]){
  const label=width+"x"+height+"-"+role+"-"+mode,combat=mode==="combat";
  await open(width,height,input,role,combat);
  await p.evaluate(({rail,viewport})=>{window.sideCheck={board:document.querySelector(viewport),buttons:[...document.querySelectorAll(rail+' button[aria-label]')]};},{rail,viewport});
  const compact=await snapshot();
  assert.deepEqual(compact.labels,combat?
    ["Participantes","Atividade","Mostrar ordem de iniciativa","Mostrar ações do turno","Próximo turno","Extras da mesa"]:
    ["Participantes","Atividade",role==="gm"?"Preparar combate":"Ver iniciativa","Extras da mesa"]);
  assert.equal(compact.phase,combat?"Rodada 1":"Cena livre");
  assert.equal(compact.ownTurn,combat);
  assert.equal(compact.visibleLabels,false);
  assert.equal(compact.writes,0);
  await shot(label+"-compact");
  await activate(toggle,input);
  await wait(sel=>document.querySelector(sel)?.getAttribute("aria-expanded")==="true",toggle);
  await settle();
  const expanded=await snapshot();
  assert.deepEqual(expanded.labels,compact.labels);
  assert.deepEqual(expanded.camera,compact.camera);
  assert.equal(expanded.phase,compact.phase);
  assert.equal(expanded.turn,compact.turn);
  assert.equal(expanded.ownTurn,compact.ownTurn);
  assert.equal(expanded.identity,true);
  assert.equal(expanded.visibleLabels,true);
  for(const state of [compact,expanded]){
    assert.equal(state.within,true);
    assert.equal(state.overlaps,false);
    assert(state.sizes.every(([w,h])=>w>=43.5&&h>=43.5));
  }
  await shot(label+"-expanded");
  await scanControls();
  for(const [trigger,name] of [[participants,"Participantes"],[activity,"Atividade"]]){
    await p.focus(trigger); // bring any scrolled destination back into the rail
    await activate(trigger,input);
    await p.waitForSelector(labelQuery(name));
    assert.equal(await p.evaluate(s=>document.querySelector(s)?.getAttribute("aria-expanded"),trigger),"true");
    await p.keyboard.press("Escape");
    await p.waitForSelector(labelQuery(name),{state:"hidden"});
    await wait(s=>document.activeElement?.matches(s),trigger);
  }
  const turnSelector=combat?rail+' [aria-label="Mostrar ordem de iniciativa"]':
    rail+(role==="gm"?' [aria-label="Preparar combate"]':' [aria-label="Ver iniciativa"]');
  await p.focus(turnSelector);
  await activate(turnSelector,input);
  const actionSheet=labelQuery(combat?"Ordem de iniciativa":"Antes do primeiro turno");
  await p.waitForSelector(actionSheet);
  await p.keyboard.press("Escape");
  await p.waitForSelector(actionSheet,{state:"hidden"});
  await wait(s=>document.activeElement?.matches(s),turnSelector);
  await p.focus(toggle);
  await activate(toggle,input);
  await wait(s=>document.querySelector(s)?.getAttribute("aria-expanded")==="false",toggle);
  const final=await snapshot();
  assert.deepEqual(final.camera,compact.camera);
  assert.equal(final.writes,compact.writes);
  console.log(JSON.stringify({case:label,input,labels:expanded.labels,phase:expanded.phase,turn:expanded.turn,
    sameControls:true,cameraUnchanged:true,focusRestored:true,hitTargets:true,writes:final.writes}));
}
await open(1440,900,"keyboard","gm",true);
await activate('button[aria-label="Expandir bandeja"]',"keyboard");
await activate(activity,"keyboard");
await p.waitForSelector(labelQuery("Atividade"));
await viewportSize(844,390,true);
await wait(()=>document.querySelector("[data-tabletop-zone=play]").inert);
await p.waitForSelector(labelQuery("Atividade"));
await p.keyboard.press("Escape");
await p.waitForSelector(labelQuery("Atividade"),{state:"hidden"});
await wait(sel=>document.activeElement?.matches(sel),tray+' button[aria-controls="table-pieces-body"]');
assert.equal((await snapshot()).writes,0);
console.log(JSON.stringify({case:"open panel through wide-to-short resize",dialogPreserved:true,hiddenRailInert:true,focusReturnedToTray:true}));
await open(390,844,"keyboard","gm",false,"&sidebarPending=1");
await wait(()=>!!document.querySelector('[data-saving="true"]'));
await activate(toggle,"keyboard");
await wait(()=>[...document.querySelectorAll('[role="status"]')].some(e=>e.textContent.trim()==="Salvando alterações."));
assert.equal((await snapshot()).writes,0);
console.log(JSON.stringify({case:"save indicator",sameStatusAcrossModes:true,writes:0}));
await open(1440,900,"mouse","gm",true);
await activate(extras,"mouse");
await p.waitForSelector('[role="menu"][data-state="open"]');
await activate(toggle,"mouse");
await p.waitForSelector('[role="menu"]',{state:"hidden"});
await wait(s=>document.activeElement?.matches(s),toggle);
await activate(extras,"keyboard");
await p.waitForSelector('[role="menu"][data-state="open"]');
await p.keyboard.press("Escape");
await p.waitForSelector('[role="menu"]',{state:"hidden"});
await wait(s=>document.activeElement?.matches(s),extras);
await activate(extras,"keyboard");
await p.waitForSelector('[role="menu"][data-state="open"]');
await p.focus(toggle);
await p.waitForSelector('[role="menu"]',{state:"hidden"});
await wait(s=>document.activeElement?.matches(s),toggle);
await activate(extras,"keyboard");
await p.waitForSelector('[role="menu"][data-state="open"]');
await p.click('loc=role:menuitem[name="Sessão da mesa"]');
await p.waitForSelector(labelQuery("Sessão da mesa"));
await wait(()=>document.activeElement?.closest('[role="dialog"]')!==null);
await p.keyboard.press("Escape");
await p.waitForSelector(labelQuery("Sessão da mesa"),{state:"hidden"});
await wait(s=>document.activeElement?.matches(s),extras);
assert.equal((await snapshot()).writes,0);
console.log(JSON.stringify({case:"Extras dismissal and handoff",outsidePointerFocusPreserved:true,outsideFocusPreserved:true,escapeRestored:true,dialogHandoff:true,writes:0}));
await activate('button[aria-label="Expandir bandeja"]',"keyboard");
await activate(extras,"keyboard");
await p.waitForSelector('[role="menu"][data-state="open"]');
await viewportSize(844,390,true);
await wait(()=>document.querySelector("[data-tabletop-zone=play]").inert);
await p.keyboard.press("Escape");
await p.waitForSelector('[role="menu"]',{state:"hidden"});
await wait(sel=>document.activeElement?.matches(sel),tray+' button[aria-controls="table-pieces-body"]');
assert.equal((await snapshot()).writes,0);
console.log(JSON.stringify({case:"Extras dismisses with hidden trigger",focusReturnedToTray:true,writes:0}));
await open(390,844,"keyboard","player",true,"&sidebarReaction=1");
const reaction=rail+' button[aria-label="Reação disponível"]';
const readReaction=()=>p.evaluate(({rail,reaction})=>({
  label:document.querySelector(reaction)?.getAttribute("aria-label"),
  cue:document.querySelector(rail+' [data-play-reply-cue]')?.textContent.trim(),
}),{rail,reaction});
const waiting=await snapshot();
assert.equal(waiting.turn,"Vez de Synthetic Lead");
assert.equal(waiting.ownTurn,false);
assert.deepEqual(await readReaction(),{label:"Reação disponível",cue:"Reação disponível"});
await activate(toggle,"keyboard");
const expandedReaction=await snapshot();
assert.equal(expandedReaction.turn,waiting.turn);
assert.equal(expandedReaction.ownTurn,false);
assert.deepEqual(await readReaction(),{label:"Reação disponível",cue:"Reação disponível"});
assert.equal(expandedReaction.writes,0);
console.log(JSON.stringify({case:"off-turn player reaction",turn:waiting.turn,ownTurn:false,reactionCuePreserved:true,writes:0}));
