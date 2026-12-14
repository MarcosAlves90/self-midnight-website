const {strict:assert}=await import("node:assert");
const {mkdir}=await import("node:fs/promises");
// Supply characterCardOptions={space,port,evidence} in a disposable agent-owned Ego space.
const {space,port,evidence}=characterCardOptions;
assert(Number.isInteger(space)&&Number.isInteger(port)&&port>1024&&port<65536);
const qa=await taskSpace(space),p=qa.page("p1");
assert((await qa.tabs()).find(x=>x.label==="p1")?.openedBy==="agent");
const host="http://127.0.0.1:"+port;
if(evidence)await mkdir(evidence,{recursive:true});
const id=i=>"619f0000-0000-4000-9000-"+String(i).padStart(12,"0");
const synth={attributes:["FOR","VIG","AGI","DES","LUT","INT","PRO","PRE"].map(id=>(
 {id,name:id,abbreviation:id,color:"blue",value:0,type:"attribute"}
)),skills:[],powers:[],advantages:[],customDescriptors:[],
 identity:Object.fromEntries(["alternateIdentity","gender","age","height","weight","eyes","hair","groupAffiliation",
  "baseOfOperations","powerOrigin","motivation","placeOfBirth","occupation","history"].map(key=>[key,""])),
};
const items=n=>Array.from({length:n},(_,i)=>({...synth,id:id(i+1),userId:"local-user",version:1,createdAt:"2026-01-01T00:00:00Z",updatedAt:new Date(Date.UTC(2026,0,1)+i*1000).toISOString(),adminHidden:i===1,
 identity:{...synth.identity,profileImage:undefined,name:"Pessoa fictícia "+(i+1),heroName:i===0?"Sentinela sintética com codinome longo de referência":"Cartão sintético "+(i+1),favoriteColor:"#415cac",complications:[],imagePosition:27},status:{powerLevel:i===0?99:10,extraPoints:0}}));
await p.cdp("Page.bringToFront",{});
await p.goto(host+"/dashboard",{timeout:65000});
assert.equal(new URL(await p.url()).origin,host);
const populate=n=>p.evaluate(({characters,key})=>{
 localStorage.setItem("midnight-local-characters:local-user",JSON.stringify(characters));
 localStorage.setItem("midnight-local-last-selected:local-user",JSON.stringify(key));
},{characters:items(n),key:id(1)});
const boxData=()=>p.evaluate(()=>{
 const cardSelector="[data-character-card]"; const all=[...document.querySelectorAll(cardSelector)].filter(e=>e.getBoundingClientRect().width>0);
 const nav=performance.getEntriesByType("navigation")[0];
 return {count:all.length, viewport:[innerWidth,innerHeight], pageOverflow:document.documentElement.scrollWidth-innerWidth,
  nav:{domContentLoaded:Math.round(nav.domContentLoadedEventEnd),load:Math.round(nav.loadEventEnd)},
  requests:{local:performance.getEntriesByType("resource").filter(x=>new URL(x.name).origin===location.origin).length,
   external:performance.getEntriesByType("resource").filter(x=>!["data:","blob:"].includes(new URL(x.name).protocol)&&new URL(x.name).origin!==location.origin).length},
  samples:all.slice(0,3).map(e=>{
   const x=e.getBoundingClientRect(),s=e.querySelector("[data-character-card-surface]"), t=s?.querySelector("[data-character-portrait]");
   const b=t?.getBoundingClientRect(), f=s?.querySelector("[data-character-card-footer]")?.getBoundingClientRect();
   return {size:[x.width,x.height], ratio:+(x.width/x.height).toFixed(5),hidden:s?.hasAttribute("data-character-card-hidden"),
     accent:s?getComputedStyle(s).getPropertyValue("--card-accent").trim():null,portrait:b?[b.width,b.height]:null,
     controls:e.querySelectorAll("button").length,footer:f?.height};
  })};
});
await populate(3);
for(const [width,height] of [[1440,900],[768,1024],[390,844],[320,740]]){
 await p.cdp("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<=390});
 for(const [label,path] of [["gallery","/dashboard/galeria"],["recent","/dashboard"],["identity","/dashboard/individual/"+id(1)]]){
  await p.goto(host+path,{timeout:65000});
  await p.waitForSelector("[data-character-card-surface]",{timeout:20000});
  const d=await boxData();console.log(JSON.stringify({label,width,...d}));
  assert.ok(d.count>0&&d.pageOverflow<=0);assert.ok(d.samples.every(x=>Math.abs(x.ratio-5/7)<0.002));
  await p.evaluate(()=>document.querySelector("[data-character-card]").scrollIntoView({block:"center"}));
  if(evidence)await p.screenshot({path:evidence+"/"+label+"-"+width+".png"});
 }
}
await p.cdp("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:1,mobile:false});
for(const count of [3,20,50,100]){
 await populate(count);
 for(let run=0;run<3;run++){
  await p.goto(host+"/dashboard/galeria",{timeout:65000});
  await p.waitForFunction(n=>document.querySelectorAll("[data-character-card-surface]").length===n,count,{timeout:20000});
  const d=await boxData(),readyAtMs=await p.evaluate(()=>Math.round(performance.now()));
  console.log(JSON.stringify({label:"gallery-load",count,run,readyAtMs,...d}));
 }
}
