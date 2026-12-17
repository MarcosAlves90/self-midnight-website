const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_DIR);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true});
 try {
  for(const width of [1440,390]) {
   const page=await browser.newPage({viewport:{width,height:900},reducedMotion:"reduce"});
   let external=0;
   page.on("request",r=>{const u=new URL(r.url());if(u.protocol.startsWith("http")&&u.hostname!=="127.0.0.1")external++;});
   const go=(n,f)=>page.goto(`http://127.0.0.1:37621/qa-card-619-stress?count=${n}&frame=${f}`,{timeout:90000});
   await go(3,"modern"); // Prime the route compilation independently of the measurements.
   for(const count of [3,20,50,100]){
    const paired=[];
    for(let round=0;round<3;round++){
     const frames=round===1?["glacial","modern"]:["modern","glacial"];
     const pair={};
     for(const frame of frames){
      const begin=performance.now();
      const result=await go(count,frame);
      const elapsed=Math.round(performance.now()-begin);
      assert.equal(result.status(),200);assert.equal(await page.locator("[data-character-card-surface]").count(),count);
      pair[frame]=await page.evaluate(()=>({
       width:document.querySelector("[data-character-card-surface]").getBoundingClientRect().width,
       height:document.querySelector("[data-character-card-surface]").getBoundingClientRect().height,
       overflow:document.documentElement.scrollWidth-innerWidth,
       resources:[...new Set(performance.getEntriesByType("resource").map(r=>new URL(r.name).pathname))].sort(),
       requests:performance.getEntriesByType("resource").length,
      }));
      pair[frame].elapsed=elapsed;
     }
     const {modern,glacial}=pair;
     assert.deepEqual(modern.resources,glacial.resources);
     assert.equal(modern.width,glacial.width); assert.equal(modern.height,glacial.height);
     assert.equal(modern.overflow,0); assert.equal(glacial.overflow,0);
     paired.push([modern.elapsed,glacial.elapsed,modern.requests,glacial.requests]);
    }
    console.log(JSON.stringify({width,count,paired,external}));
   }
   assert.equal(external,0);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
