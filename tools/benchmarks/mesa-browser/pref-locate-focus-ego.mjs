// Default-off keyboard handoff from both existing locators into the selected artwork actions.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { space, port=19641, evidence } = prefLocateOptions;
const p=(await taskSpace(space)).page("p1");
const url="http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?preferences=1&preferenceRoom="+randomUUID()+"&room="+randomUUID();
const dock='[data-tabletop-zone="selection"]';
const layers='[data-tabletop-layers-panel]';
await p.cdp("Page.bringToFront",{});
await p.goto(url,{timeout:26000});
await p.cdp("Emulation.setDeviceMetricsOverride",{width:1440,height:900,mobile:false,deviceScaleFactor:1});
await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:false});
await p.cdp("Page.bringToFront",{});
await p.waitForFunction(()=>window.mesaRegression?.preferenceReads>0,undefined,{timeout:9500});

for(const [source,item,menu] of [
  ["layers","Imagem 1","Opções da imagem"],
  ["layers","Desenho 1","Opções da marcação"],
  ["layers","Synthetic caption","Opções do texto"],
  ["finder","Imagem 1","Opções da imagem"],
]){
  if(source==="layers"){
    await p.focus('[data-art-tool="layers"]');await p.keyboard.press("Enter");
    await p.waitForSelector(layers+" ol");
  }else{
    await p.focus('button[aria-label="Ajustes do mapa"]');await p.keyboard.press("Enter");
    await p.click('loc=role:button[name="Localizar peça na mesa"]',{label:"Open the existing piece finder"});
    await p.waitForSelector('loc=role:dialog[name="Selecionar peça no mapa"]');
  }
  await p.evaluate(item=>{
    const button=[...document.querySelectorAll('[role="dialog"] li button')].find(b=>b.textContent.trim().endsWith(item));
    if(!button)throw Error("Missing placed "+item);
    button.focus();
  },item);
  await p.keyboard.press("Enter");
  await p.waitForSelector('[role="dialog"]',{state:"hidden"});
  await p.waitForFunction(label=>document.activeElement?.hasAttribute("data-map-art-options")&&document.activeElement?.getAttribute("aria-label")===label,menu,{timeout:5000});
  const focus=await p.evaluate(({dock})=>{
    const active=document.activeElement;
    return { label:active?.getAttribute("aria-label"), map:active?.matches("[data-map-viewport]"),
      dock:!!active?.closest(dock), target:active?.hasAttribute("data-map-art-options") };
  },{dock});
  console.log(JSON.stringify({source,item,expected:menu,...focus}));
  assert.equal(focus.label,menu);
  assert.equal(focus.dock,true);
  assert.equal(focus.target,true);
  await p.keyboard.press("Enter");
  await p.waitForSelector('[role="menu"]');
  if(evidence&&item==="Desenho 1")await p.screenshot({path:evidence+"/1440-located-stroke-keyboard-menu.png"});
  await p.keyboard.press("Escape");
  await p.waitForSelector('[role="menu"]',{state:"hidden"});
}
assert.equal(await p.evaluate(()=>window.mesaRegression.writes.length+window.mesaRegression.artWrites.length),0);
