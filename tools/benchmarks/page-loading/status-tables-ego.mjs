// Reproducible synthetic Status comparison; only local-mode localhost servers.
const {strict:assert}=await import("node:assert");
const {mkdir}=await import("node:fs/promises");
const {space,baselinePort,port,evidence}=statusTablesOptions;
assert(Number.isInteger(space) && Number.isInteger(baselinePort) && Number.isInteger(port));
const p=(await taskSpace(space)).page("p1");
const id="character-617f0a00-a1d2-4999-9100-000000000617";
const attributes=[
 ["FOR","Força","red"],["VIG","Vigor","green"],["AGI","Agilidade","amber"],["DES","Destreza","yellow"],
 ["LUT","Luta","maroon"],["INT","Intelecto","blue"],["PRO","Prontidão","indigo"],["PRE","Presença","purple"],
].map(([id,name,color])=>({id,name,color,abbreviation:id,value:0,type:"attribute"}));
const specialties=attributes.map(({id})=>({id:"qa-accent-"+id,name:"Amostra de perícia com nome longo "+id,attribute:id,value:1,others:0}));
const fixture={
 id,userId:"local-user",createdAt:"2026-01-01T00:00:00Z",updatedAt:"2026-01-01T00:00:00Z",version:1,
 identity:{name:"Ficha sintética #617",heroName:"Tabelas do Status",complications:[],favoriteColor:"#000000"},
 attributes,skills:[...specialties,
  {id:"ACRO",name:"Acrobacia",attribute:"AGI",value:0,others:0,onlyTrained:true},
  {id:"FURTIVIDADE",name:"Furtividade",attribute:"AGI",value:0,others:0}],
 status:{powerLevel:10,extraPoints:0},
 defenses:{aparar:3,esquiva:3,fortitude:3,resistencia:1,vontade:3,manualBonuses:{resistencia:1}},
 powers:[{id:"synthetic-armor",name:"Armadura fictícia",rank:1,descriptors:[],modifiers:[],
   effects:[{id:"protecao",name:"Proteção",baseCost:1,description:"",category:"defesa",action:"nenhuma",range:"pessoal",duration:"permanente"}]}],
 advantages:Array.from({length:50},(_,i)=>({id:"qa-617-adv-"+i,advantageId:"sorte",ranks:1,notes:i===0?"Nota inteiramente fictícia. ".repeat(20):""})),
};
if(evidence) await mkdir(evidence,{recursive:true});
const selectors={skills:'table:has(button[aria-label^="Rolar perícia"])',defenses:'table:has(tr[data-defense-row])',
 advantages:'table[aria-label="Vantagens adquiridas"]'};
const shot=name=>evidence&&p.screenshot({path:evidence+"/"+name+".png"});
const wait=(fn,arg)=>p.waitForFunction(fn,arg,{timeout:12000});
const collect=()=>p.evaluate(s=>{
 const box=e=>e?.getBoundingClientRect();
 const cx=e=>{const r=box(e);return (r.left+r.right)/2};
 const colors=[...document.querySelectorAll("[data-attribute-card]")].map(e=>({
   key:e.dataset.attributeCard,accent:getComputedStyle(e).getPropertyValue("--attribute-accent").trim(),
   bg:getComputedStyle(e).backgroundColor,line:getComputedStyle(e).borderInlineStartColor,
 }));
 const data={};
 for(const [set,sel] of Object.entries(s)){
   const t=document.querySelector(sel), sc=t.closest("[data-slot=table-container]");
   const headers=[...t.tHead.rows[0].cells].filter(e=>box(e).width>0);
   const rows=[...t.tBodies[0].rows].filter(r=>r.cells.length>1);
   const markers=t.querySelectorAll("sup").length;
   const centers=rows.slice(0,50).map(r=>{
     const cell=r.lastElementChild;
     const value=cell.querySelector("[data-status-number]")??cell;
     const range=document.createRange();
     range.selectNodeContents(value);
     const b=range.getBoundingClientRect();
     return Math.round((b.x+b.width/2-cx(cell))*100)/100;
   }).filter(Number.isFinite);
   const accents=rows.map(r=>({
     label:r.firstElementChild.textContent.trim(),stroke:getComputedStyle(r.firstElementChild).borderLeftColor,
     line:getComputedStyle(r.firstElementChild).borderLeftWidth,
     bg:getComputedStyle(r).backgroundColor,token:getComputedStyle(r).getPropertyValue("--attribute-accent").trim(),
   }));
   data[set]={scroll:[sc.clientWidth,sc.scrollWidth],count:rows.length,markers,centers,accents,
     header:headers.map(h=>({background:getComputedStyle(h).backgroundColor,tl:getComputedStyle(h).borderTopLeftRadius,tr:getComputedStyle(h).borderTopRightRadius})),
     hasFooter:!!t.tFoot,sticky:t.tHead&&getComputedStyle(t.tHead).position,backing:getComputedStyle(t.tHead).backgroundColor,
     h:rows.slice(0,2).map(r=>r.offsetHeight)};
 }
 const hero=document.querySelector('[aria-label^="Resistência:"][aria-label*="Ver modificadores"]');
 const total=hero?.querySelector("[data-status-number]");
 const rr=total?document.createRange():null;
 if(rr)rr.selectNodeContents(total);
 return {colors,data,viewport:[innerWidth,document.documentElement.scrollWidth],
   modified:hero?{raw:hero.textContent.trim(),shift:rr?Math.round((cx(hero.closest("td"))-(rr.getBoundingClientRect().left+rr.getBoundingClientRect().width/2))*100)/100:null}:null,
   referenceRadius:getComputedStyle(document.querySelector(s.skills+" tfoot .rounded-b-md")).borderBottomLeftRadius,
   referenceFooter:getComputedStyle(document.querySelector(s.skills+" tfoot .rounded-b-md")).backgroundColor};
},selectors);
await p.cdp("Page.bringToFront",{});
for(const [label,testPort] of [["before",baselinePort],["after",port]]){
 const base="http://127.0.0.1:"+testPort;
 await p.cdp("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await p.goto(base+"/dashboard",{timeout:60000});
 await p.evaluate(f=>{
   localStorage.setItem("midnight-local-characters:local-user",JSON.stringify([f]));
   localStorage.setItem("midnight-local-last-selected:local-user",JSON.stringify(f.id));
 },fixture);
 for(const [width,height] of [[1440,900],[768,1024],[390,844],[320,740]]){
  await p.cdp("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<=390});
  await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:width<=390});
  await p.goto(base+"/dashboard/status/"+id,{timeout:60000});
  try{await p.waitForSelector(selectors.defenses,{timeout:6000})}
  catch{await p.reload({timeout:60000});await p.waitForSelector(selectors.defenses,{timeout:30000})}
  await p.waitForSelector(selectors.advantages);
  const measured=await collect();
  console.log(JSON.stringify({label,width,height,...measured,data:Object.fromEntries(Object.entries(measured.data).map(([key,v])=>[key,{...v,accents:v.accents.slice(0,32)}]))}));
  if(label==="after"){
    assert.equal(measured.colors.length,8);
    assert.ok(measured.modified&&Math.abs(measured.modified.shift)<=1.5,JSON.stringify(measured.modified));
    assert.equal(measured.data.defenses.hasFooter,false);
    assert.equal(measured.data.advantages.sticky,"sticky");
    for(const table of Object.values(measured.data)){
      assert.ok(table.header.every(h=>h.background===measured.referenceFooter));
      assert.equal(table.header[0].tl,measured.referenceRadius);assert.equal(table.header.at(-1).tr,measured.referenceRadius);
      assert.equal(table.scroll[0],table.scroll[1],JSON.stringify(table.scroll));
    }
    const map=new Map(measured.colors.map(c=>[c.accent,c]));
    for(const key of ["skills","defenses"]){
      const accented=measured.data[key].accents;
      assert.ok(accented.every(c=>c.line==="2px"));
      assert.ok(accented.filter(c=>map.has(c.token)).every(c=>c.bg===map.get(c.token).bg&&c.stroke===map.get(c.token).line));
    }
    assert.equal(new Set(measured.data.skills.accents.filter(x=>map.has(x.token)).map(x=>x.token)).size,8);
    assert.ok(measured.data.advantages.accents.every(x=>!x.token&&x.line==="0px"));
  }
  for(const [what,sel] of Object.entries(selectors)){
    await p.evaluate(s=>document.querySelector(s).scrollIntoView({block:"start"}),sel);
    await shot(label+"-"+what+"-"+width);
  }
  if(label==="after"&&width===320){
    const sc=selectors.advantages;
    const sticky=await p.evaluate(s=>{
      const t=document.querySelector(s), deck=t.closest("[data-slot=table-container]");
      deck.scrollTop=240;
      return {scroll:deck.scrollTop,head:Math.round(t.tHead.getBoundingClientRect().top-deck.getBoundingClientRect().top),
        foot:Math.round(t.tFoot.getBoundingClientRect().bottom-deck.getBoundingClientRect().bottom),max:deck.scrollHeight};
    },sc);
    assert.ok(sticky.scroll>=200&&Math.abs(sticky.head)<=2&&Math.abs(sticky.foot)<=2,JSON.stringify(sticky));
    console.log(JSON.stringify({label,width,sticky}));
    await shot("after-advantages-320-sticky");
  }
 }
}

// Keep a modified numeral centered independently from the marker even for
// signed and multi-digit values at the narrowest supported viewport.
const row='tr[data-defense-row="Resistência"]';
const manual='input[aria-label="Bônus manual: Resistência"]';
const help='button[aria-label="Ajustes de Resistência"]';
await p.evaluate(row=>document.querySelector(row).scrollIntoView({block:"center"}),row);
assert.equal(await p.evaluate(({row,help})=>{
 const h=document.querySelector(row+" th"),e=h.querySelector(help),r=e.getBoundingClientRect(),b=h.getBoundingClientRect();
 return r.left>=b.left&&r.right<=b.right+1&&r.top>=b.top-1&&r.bottom<=b.bottom+1&&
   e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
},{row,help}),true);
await p.evaluate(()=>{
 const button=document.querySelector('button[aria-label="Editar progressão"]');
 button.scrollIntoView({block:"center"});button.click();
});
await p.waitForSelector(manual);
for(const value of ["+9","-20","+9999","-9999","+1"]){
 await p.fill(manual,value);
 await p.keyboard.press("Enter");
 await wait(({manual,value})=>document.querySelector(manual)?.value===value,{manual,value});
 const result=await p.evaluate(row=>{
  const t=document.querySelector(row).lastElementChild;
  const number=t.querySelector("[data-status-number]"), mark=t.querySelector("sup");
  const range=document.createRange();range.selectNodeContents(number);
  const r=t.getBoundingClientRect(),m=mark.getBoundingClientRect();
  return {value:number.textContent,lines:[...range.getClientRects()].map(b=>Math.round((b.x+b.width/2-(r.x+r.width/2))*100)/100),
    markWithin:m.left>=r.left&&m.right<=r.right&&m.top>=r.top&&m.bottom<=r.bottom};
 },row);
 assert.ok(result.markWithin&&result.lines.every(shift=>Math.abs(shift)<=1.5),JSON.stringify(result));
 if(value==="+9"||value==="-20") assert.equal(result.lines.length,1);
 if(Math.abs(Number(value))===9999) assert.ok(result.lines.length<=2,JSON.stringify(result));
 if(value==="-9999")await shot("after-defenses-320-signed-detail");
 console.log(JSON.stringify({entered:value,...result}));
}
