const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_DIR);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true});
 try {
 for (const width of [1440,768,390,320]) {
  const page=await browser.newPage({viewport:{width,height:920},reducedMotion:"reduce"});
  const external=new Set();
  page.on("request",req=>{ const url=new URL(req.url());if(url.protocol.startsWith("http")&&!["127.0.0.1","localhost"].includes(url.hostname))external.add(url.origin);});
  const response=await page.goto("http://127.0.0.1:37625/qa-card-619",{timeout:90000});
  assert.equal(response.status(),200);
  await page.locator('[data-qa-frame="mesozoic"]').first().waitFor({timeout:12000});
  await page.evaluate(async()=>{await document.fonts.ready; await Promise.all([...document.images].filter(x=>x.loading==="eager").map(x=>x.decode()));});
  const figures=await page.locator("[data-qa-frame]").evaluateAll(nodes=>nodes.map(fig=>{
   const w=fig.querySelector("[data-character-card-surface]"), box=w.getBoundingClientRect();
   const round=x=>Math.round(x*100)/100;
   const coords=el=>{const r=el.getBoundingClientRect();return [round(r.x-box.x),round(r.y-box.y),round(r.width),round(r.height)]};
   return {frame:fig.dataset.qaFrame,kind:fig.dataset.qaKind,box:[round(box.width),round(box.height)],
    heading:coords(w.querySelector("h3")),action:coords(w.querySelector("button")),
    np:w.querySelector('[data-character-portrait-heading] .sr-only').textContent,
    clip:getComputedStyle(w).clipPath,
    accent:getComputedStyle(w).getPropertyValue("--card-accent"),
    hidden:w.hasAttribute("data-character-card-hidden"),
    inert:getComputedStyle(w.firstElementChild).pointerEvents==="none"};
  }));
  assert.equal(figures.length,8);
  for(let i=0;i<figures.length;i+=2){
   const [a,b]=figures.slice(i,i+2);
   assert.deepEqual(a.box,b.box); assert.deepEqual(a.heading,b.heading); assert.deepEqual(a.action,b.action);
   assert.ok(Math.abs(a.box[0]/a.box[1]-5/7)<0.002);
   assert.equal(a.clip,"none"); assert.ok(b.clip.startsWith("polygon("));
   assert.equal(a.accent,b.accent); assert.equal(a.hidden,b.hidden); assert.equal(a.np,b.np); assert.ok(a.inert&&b.inert);
  }
  assert.deepEqual([...external],[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(()=>document.activeElement.textContent.trim()),"Ver ficha");
  for(const button of await page.locator('[data-qa-frame="mesozoic"] button').all()){
   await button.focus();
   assert.equal(await button.evaluate(b=>document.activeElement===b),true);
   await button.click({trial:true});
  }
  console.log(JSON.stringify({width,figureWidth:figures[0].box[0],figureHeight:figures[0].box[1],external:[...external]}));
  await page.screenshot({path:process.argv[2]+"/"+width+".png",fullPage:true});
  await page.close();
 }
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
