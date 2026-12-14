// Reuse a verified fictional sheet, mutate only local fixture state.
const {strict:assert}=await import("node:assert");
const {mkdir}=await import("node:fs/promises");
const {space,baselinePort,port,evidence}=toughnessHelpOptions;
assert(Number.isInteger(space) && Number.isInteger(baselinePort) && Number.isInteger(port));
const p=(await taskSpace(space)).page("p1");
const id="character-616f0a00-a1d2-4999-9100-000000000616";
const attributes = [
 ["FOR","Força","red"], ["VIG","Vigor","green"], ["AGI","Agilidade","amber"],
 ["DES","Destreza","orange"], ["LUT","Luta","red"], ["INT","Intelecto","blue"],
 ["PRO","Prontidão","cyan"], ["PRE","Presença","purple"],
].map(([id,name,color])=>({id,name,abbreviation:id,color,value:0,type:"attribute"}));
const fixture={
 id,userId:"local-user",createdAt:"2026-01-01T00:00:00Z",updatedAt:"2026-01-01T00:00:00Z",version:1,
 identity:{name:"Ficha sintética #616",heroName:"Teste de Resistência",favoriteColor:"#000000",complications:[]},
 attributes,skills:[],powers:[],advantages:[],status:{powerLevel:10,extraPoints:0},
 defenses:{aparar:3,esquiva:3,fortitude:3,resistencia:2,vontade:3,manualBonuses:{resistencia:1}},
};
if(evidence) await mkdir(evidence,{recursive:true});
const row='tr[data-defense-row="Resistência"]', detail='tr[data-defense-detail="Resistência"]';
const points='input[aria-label="Pontos de defesa: Resistência"]', bonus='input[aria-label="Bônus manual: Resistência"]';
const info='button[aria-label="Ajustes de Resistência"]', tip='[data-slot="tooltip-content"]';
const wait=(fn,arg)=>p.waitForFunction(fn,arg,{timeout:12000});
const shot=name=>evidence&&p.screenshot({path:evidence+"/"+name+".png"});
const point=s=>p.evaluate(sel=>{
 const e=document.querySelector(sel),r=e.getBoundingClientRect();
 const x=r.x+r.width/2,y=r.y+r.height/2;
 if(!e.contains(document.elementFromPoint(x,y)))throw Error("Covered: "+sel);
 return {x,y};
},s);
const metrics=(width,height,mobile)=>p.cdp("Emulation.setDeviceMetricsOverride",{width,height,mobile,deviceScaleFactor:1})
 .then(()=>p.cdp("Emulation.setTouchEmulationEnabled",{enabled:mobile}));
const inspect=()=>p.evaluate(({row,detail,info})=>{
 const e=document.querySelector(row), rect=e.getBoundingClientRect(), hdr=e.firstElementChild.getBoundingClientRect(), a=document.querySelector(info)?.getBoundingClientRect();
 const table=e.closest('[data-slot="table-container"]');
 const fields=[...table.querySelectorAll('input[aria-label^="Pontos de defesa:"],input[aria-label^="Bônus manual:"]')]
  .map(el=>{const r=el.getBoundingClientRect();return {x:Math.round(r.x),w:Math.round(r.width),h:Math.round(r.height)};});
 return {rect:[rect.x,rect.y,rect.width,rect.height], other:[...table.querySelectorAll("tr[data-defense-row]")].map(r=>[r.dataset.defenseRow,r.offsetHeight]),
  detail:document.querySelector(detail)?.offsetHeight??0,scroll:[table.scrollWidth,table.clientWidth],fields,
  inside:!a||(a.left>=hdr.left&&a.right<=hdr.right+1&&a.top>=hdr.top&&a.bottom<=hdr.bottom+1),tap:a&&[a.width,a.height]};
},{row,detail,info});
await p.cdp("Page.bringToFront",{});
for(const [label,pinnedPort] of [["before",baselinePort],["after",port]]){
 const base="http://127.0.0.1:"+pinnedPort;
 await metrics(1440,900,false);
 await p.goto(base+"/dashboard",{timeout:60000});
 await p.evaluate(f=>{
  localStorage.setItem("midnight-local-characters:local-user",JSON.stringify([f]));
  localStorage.setItem("midnight-local-last-selected:local-user",JSON.stringify(f.id));
  localStorage.setItem("midnight-local-last-selected:local-user",JSON.stringify(f.id));
 },fixture);
 for(const [width,height] of [[1440,900],[768,1024],[390,844],[320,740]]){
  await metrics(width,height,width<=390);
  await p.goto(base+"/dashboard/status/"+id,{timeout:60000});
  try { await p.waitForSelector(row,{timeout:6000}); }
  catch { await p.reload({timeout:60000}); await p.waitForSelector(row,{timeout:25000}); }
  await p.evaluate(sel=>document.querySelector(sel).scrollIntoView({block:"center"}),row);
  const locked=await inspect();
  if(label==="after"){
   assert.equal(await p.evaluate(s=>document.querySelectorAll(s).length,info),1);
   assert.equal(locked.detail,0);
   assert.equal(locked.inside,true);
   await p.focus(info);
   await wait(t=>document.querySelector(t)?.textContent.includes("Rolamento Defensivo"),tip);
   await shot("after-"+width+"-view-info");
   await p.keyboard.press("Escape");
   await wait(t=>!document.querySelector(t),tip);
  }
  await p.evaluate(()=>document.querySelector('[aria-label="Editar progressão"]').scrollIntoView({block:"center"}));
  await p.click('button[aria-label="Editar progressão"]');
  await p.waitForSelector(bonus);
  await p.evaluate(s=>document.querySelector(s).scrollIntoView({block:"center"}),row);
  if(label==="before"){
   await p.evaluate(d=>document.querySelectorAll(d+" details").forEach(x=>{x.open=true;}),detail);
   await shot("before-"+width+"-expanded");
   console.log(JSON.stringify({label,width,height,locked,...await inspect()}));
   continue;
  }
  const layout=await inspect();
  assert.equal(layout.scroll[0],layout.scroll[1],JSON.stringify(layout));
  assert.equal(layout.detail,0);
  assert.ok(layout.other.every(([,height])=>height===layout.other[0][1]),JSON.stringify(layout.other));
  assert.equal(layout.inside,true);
  assert.ok(layout.tap.every(n=>n>=24),JSON.stringify(layout.tap));
  assert.equal(layout.fields.length,10);
  for(let i=0;i<10;i+=2){
   assert.equal(layout.fields[i].x,layout.fields[0].x);
   assert.equal(layout.fields[i+1].x,layout.fields[1].x);
   assert.equal(layout.fields[i].w,layout.fields[i+1].w);
   assert.equal(layout.fields[i].h,36);
  }
  const root=(await p.cdp("DOM.getDocument",{depth:0})).root;
  const fieldDescriptions={};
  for(const [name,selector] of [["points",points],["bonus",bonus]]){
   const {nodeId}=await p.cdp("DOM.querySelector",{nodeId:root.nodeId,selector});
   const tree=await p.cdp("Accessibility.getPartialAXTree",{nodeId,fetchRelatives:false});
   fieldDescriptions[name]=tree.nodes[0].description?.value;
  }
  assert.match(fieldDescriptions.points,/orçamento de pontos de poder/);
  assert.match(fieldDescriptions.bonus,/não compra graduações nem consome PP/);
  if(width<=390){
   const pos=await point(info);
   await p.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[pos]});
   await wait(t=>document.querySelector(t)?.textContent.includes("Graduação direta"),tip);
   await p.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  }else{
   const pos=await point(info);
   await p.cdp("Input.dispatchMouseEvent",{type:"mouseMoved",...pos});
   await wait(t=>document.querySelector(t)?.textContent.includes("Graduação direta"),tip);
  }
  const popup=await p.evaluate(t=>{const r=document.querySelector(t).getBoundingClientRect();return [r.left,r.right,innerWidth];},tip);
  assert.ok(popup[0]>=0&&popup[1]<=popup[2]+1,JSON.stringify(popup));
  await shot("after-"+width+"-edit-info");
  if(width>390) await p.cdp("Input.dispatchMouseEvent",{type:"mouseMoved",x:1,y:1});
  await wait(t=>!document.querySelector(t),tip);
  await p.fill(bonus,"+10000");
  await p.keyboard.press("Enter");
  await wait(({bonus,detail})=>document.querySelector(bonus)?.getAttribute("aria-invalid")==="true"&&document.querySelector(detail)?.textContent.includes("valor anterior"),{bonus,detail});
  assert.equal(await p.evaluate(s=>document.querySelector(s).value,bonus),"+1");
  if(width===320)await shot("after-320-real-rejection");
  await p.fill(bonus,"-");
  await p.keyboard.press("Escape");
  await wait(s=>!document.querySelector(s),detail);
  if(width===320){
   await p.fill(bonus,"+9999");
   await p.keyboard.press("Enter");
   for(const kind of ["defense-limit","defense-disparity"]){
    const summary=detail+' [data-defense-rule-warning="'+kind+'"] summary';
    await p.waitForSelector(summary);
    await p.focus(summary);
    await p.keyboard.press("Enter");
    await wait(s=>document.querySelector(s)?.closest("details")?.open,summary);
   }
   await p.evaluate(s=>document.querySelector(s).scrollIntoView({block:"center"}),detail);
   await shot("after-320-real-warnings");
   await p.fill(bonus,"+1");
   await p.keyboard.press("Enter");
   await wait(s=>!document.querySelector(s),detail);
  }
  console.log(JSON.stringify({label,width,height,locked,layout,fieldDescriptions,touchLongPress:width<=390,rejectedAndPreserved:true}));
 }
}
