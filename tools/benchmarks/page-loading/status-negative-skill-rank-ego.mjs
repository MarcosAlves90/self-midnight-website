const {strict:assert}=await import("node:assert");
// Inject statusRankOptions={space, port, mode: "assert"|"reproduce"} in Ego.
const {space,port,mode}=statusRankOptions;
assert(Number.isInteger(space) && Number.isInteger(port) && port>1024 && port<65536);
assert(mode==="assert"||mode==="reproduce");
const t=await taskSpace(space);
assert((await t.tabs()).find(x=>x.label==="p1")?.openedBy==="agent","Requires an agent-owned QA tab");
const p=t.page("p1");
const id="character-617f0a00-a1d2-4999-9100-000000000617";
const ranks=[["INT",-2],["DES",-12345],["LUT",0]];
const names=ranks.map(([a])=>"QA perícia "+a);
const fixture={id,userId:"local-user",createdAt:"2026-01-01T00:00:00Z",
 updatedAt:"2026-01-01T00:00:00Z",version:1,status:{powerLevel:10,extraPoints:0},
 identity:{name:"Ficha sintética #617",complications:[],favoriteColor:"#000000"},
 attributes:ranks.map(([id],i)=>({id,abbreviation:id,name:id,color:["blue","yellow","maroon"][i],value:0,type:"attribute"})),
 skills:ranks.map(([a,value],i)=>({id:"qa-rank-"+a,name:names[i],attribute:a,value,others:0}))};
const origin="http://127.0.0.1:"+port, url=origin+"/dashboard/status/"+id;
const repro=mode==="reproduce";
await p.cdp("Page.bringToFront",{});
await p.goto(origin+"/dashboard",{timeout:60000});
assert.equal(new URL(await p.url()).origin,origin);
await p.evaluate(f=>{
 localStorage.setItem("midnight-local-characters:local-user",JSON.stringify([f]));
 localStorage.setItem("midnight-local-last-selected:local-user",JSON.stringify(f.id));
},fixture);
const measure=()=>p.evaluate(names=>names.map((name,i)=>{
 const cell=[...document.querySelectorAll("tr")].find(r=>r.firstElementChild?.textContent.includes(name)).cells[2];
 const row=cell.closest("tr");
 const warning=row.querySelector('[aria-label^="regra da casa:"]');
 const coordinates=e=>({left:e.left,right:e.right,top:e.top,bottom:e.bottom});
 const value=[...cell.querySelectorAll("span")].find(e=>e.textContent.trim()===["-2","-12345","0"][i]);
 const input=cell.querySelector("input");
 const b=cell.getBoundingClientRect();
 let parts;
 if(value){const range=document.createRange();range.selectNodeContents(value);parts=[...range.getClientRects()];}
 else parts=input?[input.getBoundingClientRect()]:[];
 const w=warning?.getBoundingClientRect();
 return {name,width:b.width,warning:warning?.getAttribute("aria-label"),warnRect:w?coordinates(w):null,cell:coordinates(b),valueRect:parts.map(coordinates),centerShift:parts.map(r=>r.x+r.width/2-(b.x+b.width/2)),description:input&&document.getElementById(input.getAttribute("aria-describedby"))?.textContent.trim()};
}),names);
let reproduced=false;
for(const [width,height] of [[1440,900],[768,1024],[390,844],[320,740]]){
 await p.cdp("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<=390});
 await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:width<=390});
 await p.goto(url,{timeout:60000});
 await p.waitForFunction(name=>document.querySelector("main")?.textContent.includes(name),names[0],{timeout:10000});
 for(const edit of [false,true]){
  if(edit){await p.evaluate(()=>document.querySelector('button[aria-label="Editar perícias"]')?.click());await p.waitForSelector('input[aria-label="QA perícia INT valor"]');}
  const m=await measure();console.log(JSON.stringify({width,edit,m}));
  for(const [i,data] of m.entries()){
   assert.equal(!!data.warning,i<2);assert.ok(data.centerShift.length>0);
   if(edit&&i<2)assert.match(data.description,/sem crédito de PP/);
   if(repro){if(!edit&&i===0&&data.centerShift.some(x=>Math.abs(x)>1))reproduced=true;}
   else {
    assert.ok(data.centerShift.every(x=>Math.abs(x)<=0.1),JSON.stringify(data));
    if(data.warnRect){const w=data.warnRect;assert.ok(w.top>=data.cell.top&&w.bottom<=data.cell.bottom);assert.ok(data.valueRect.every(r=>r.top>=w.bottom));}
   }
  }
 }
}
if(repro)assert.ok(reproduced,"No original negative read-only alignment shift");
