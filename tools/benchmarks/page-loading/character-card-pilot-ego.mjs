const {strict:assert}=await import("node:assert");
const {mkdir}=await import("node:fs/promises");
const {port,evidence,name}=cardPilotOptions;
assert(Number.isInteger(port)&&port>1024&&port<65536);
const s=(await listTaskSpaces()).find(x=>x.name===name);
const t=await taskSpace(s?.id??name);
const p=t.page("p1");
assert((await t.tabs()).find(a=>a.label==="p1")?.openedBy==="agent");
if(evidence)await mkdir(evidence,{recursive:true});
for(const [width,height] of [[1440,900],[768,1024],[390,844],[320,740]]){
 await p.cdp("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<=390});
 await p.goto("http://127.0.0.1:"+port+"/qa-card-619",{timeout:65000});
 await p.waitForSelector('[data-qa-frame="corsair"]',{timeout:18000});
 const geometry=await p.evaluate(()=>{
  const data=[...document.querySelectorAll("[data-qa-frame]")].map(e=>{
   const box=e.getBoundingClientRect(),ui=e.querySelector("[data-character-portrait-heading]"),button=e.querySelector("button");
   const h=ui.getBoundingClientRect(),target=button.getBoundingClientRect(),surface=e.querySelector("[data-character-card-surface]");
   const body=surface.firstElementChild;
   const atCenter=document.elementFromPoint(target.x+target.width/2,target.y+target.height/2);
   return {width:box.width,height:box.height,hero:ui.querySelector("h3").textContent,label:button.textContent,
    heading:[h.x-box.x,h.y-box.y,h.width,h.height], action:[target.x-box.x,target.y-box.y,target.width,target.height],
    decoration:getComputedStyle(body).backgroundImage, hidden:surface.hasAttribute("data-character-card-hidden"),
    paintedAccent:getComputedStyle(surface).getPropertyValue("--card-accent").trim(),
    visibleHit:atCenter===null||button.contains(atCenter)||target.y>=innerHeight};
  });
  return {layout:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,data};
 });
 assert.equal(geometry.data.length,4);
 assert.ok(geometry.overflow<=0);
 for(const [modern,corsair] of [geometry.data.slice(0,2),geometry.data.slice(2)]){
  assert.equal(modern.width,corsair.width);
  assert.equal(modern.height,corsair.height);
  assert.ok(Math.abs(modern.width/modern.height-5/7)<0.002);
  assert.deepEqual(modern.heading,corsair.heading);
  assert.deepEqual(modern.action,corsair.action);
  assert.equal(modern.hero,corsair.hero);
  assert.equal(modern.label,corsair.label);
  assert.equal(modern.hidden,corsair.hidden);
  assert.equal(modern.paintedAccent,corsair.paintedAccent);
  assert.ok(modern.visibleHit&&corsair.visibleHit);
  assert.notEqual(modern.decoration,corsair.decoration);
 }
 assert.notEqual(geometry.data[1].paintedAccent,geometry.data[3].paintedAccent);
 console.log(JSON.stringify({width,geometry}));
 if(evidence)await p.screenshot({path:evidence+"/"+width+".png"});
}
