// Crowded fictional stack. Temporarily opt the passive indicator into hit-testing
// to inspect its paint stacking, then restore it without dispatching any action.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { space, port = 19640, evidence } = coveredLocateOptions;
const page = (await taskSpace(space)).page("p1");
const panel = '[data-tabletop-layers-panel]';
await page.goto("http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?layerList=1&heavyLayers=1&role=player&room="+randomUUID());
await page.cdp("Emulation.setDeviceMetricsOverride",{width:1440,height:900,mobile:false,deviceScaleFactor:1});
await page.cdp("Emulation.setTouchEmulationEnabled",{enabled:false});
await page.cdp("Page.bringToFront",{});
await page.click('[data-art-tool="layers"]',{label:"Open the crowded Layers list"});
await page.waitForSelector(panel+" ol");
assert.equal(await page.evaluate(sel=>document.querySelectorAll(sel+" li").length,panel),26);
const image='loc=role:button[name="Imagem 1"]';
await page.focus(image);
await page.keyboard.press("Enter");
await page.waitForSelector(panel,{state:"hidden"});
await page.waitForSelector("[data-layer-located]");
const result=await page.evaluate(()=>{
  const indicator=document.querySelector("[data-layer-located]");
  const cover=document.querySelector('[data-scene-marker-id="cover-15"]');
  const next=indicator.getBoundingClientRect(),c=cover.getBoundingClientRect();
  const x=next.x+next.width/2,y=next.y+2;
  const sceneIndex=Number(cover.closest('[style*="z-index"]')?.style.zIndex);
  const coverIntersects=x>c.left&&x<c.right&&y>c.top&&y<c.bottom;
  const saved=indicator.style.pointerEvents;
  const passive=getComputedStyle(indicator).pointerEvents==="none";
  indicator.style.pointerEvents="auto";
  let locatorOnTop;
  try{locatorOnTop=document.elementFromPoint(x,y)===indicator;}
  finally{indicator.style.pointerEvents=saved;}
  return { coverIntersects, sceneIndex, locatorOnTop, passive, writes:window.mesaRegression.writes.length+
    window.mesaRegression.artWrites.length+window.mesaRegression.layerWrites.length };
});
console.log(JSON.stringify({scenario:"covered locate marker",size:26,viewport:"1440x900",...result}));
assert.equal(result.coverIntersects,true);
assert.ok(result.sceneIndex>30);
assert.ok(result.passive);
assert.equal(result.locatorOnTop,true);
assert.equal(result.writes,0);
if(evidence)await page.screenshot({path:evidence+"/1440-locate-above-crowded-stack.png"});
