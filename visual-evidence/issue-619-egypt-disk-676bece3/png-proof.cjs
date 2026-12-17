const assert = require("node:assert/strict");
const path = require("node:path");
const { mkdir } = require("node:fs/promises");
const { chromium } = require(process.env.PLAYWRIGHT_DIR);
const sharp = require(process.env.SHARP_DIR);
(async()=>{
 const evidence=process.argv[2];
 await mkdir(evidence,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true});
 try{
  for(const width of [1440,390,320]){
   const page=await browser.newPage({viewport:{width,height:900},acceptDownloads:true});
   const external=new Set();
   page.on("request",r=>{const u=new URL(r.url());if(u.protocol.startsWith("http")&&u.hostname!=="127.0.0.1")external.add(u.origin);});
   const response=await page.goto("http://127.0.0.1:37622/qa-card-619-png",{timeout:90000});
   assert.equal(response.status(),200);
   const card=page.locator("[data-character-card]");
   const data={width,files:[]};
   const buffers=new Map();
   for(const portrait of ["portrait","fallback"]){
    if(portrait==="fallback") await page.getByRole("button",{name:"Toggle portrait"}).click();
    assert.equal(await card.locator("h2").textContent(),"Sentinela fictícia de nome longo para teste");
    assert.equal(await card.locator(".sr-only").textContent(),"Nível de poder 99");
    assert.equal(await card.locator("button,a,input,form").count(),0);
    assert.equal(await card.locator("img").count(),portrait==="portrait"?1:0);
    if(portrait==="portrait") await card.locator("img").evaluate(e=>e.decode());
    const box=await card.boundingBox();
    assert.equal(box.width,320);assert.equal(box.height,448);
    const maskBottom=portrait==="fallback"?await card.evaluate(node=>
      node.querySelector("[data-character-portrait] svg").getBoundingClientRect().bottom - node.getBoundingClientRect().top):null;
    for(const frame of ["modern","corsair","egypt"]){
     if(frame==="egypt"){
      const target=await card.locator('[data-character-portrait-heading] .sr-only').evaluate(el=>{
       const badge=el.parentElement.getBoundingClientRect();
       const surface=el.closest('[data-character-card-surface]').getBoundingClientRect();
       return {top:badge.top-surface.top, shoulder:Math.min(surface.height*0.04,
        parseFloat(getComputedStyle(document.documentElement).fontSize)*0.55)};
      });
      assert.ok(target.top>=target.shoulder,"Egypt shoulder crosses the protected power badge");
     }
     const pending=page.waitForEvent("download",{timeout:45000});
     await page.locator(`[data-frame="${frame}"]`).click();
     const download=await pending;
     assert.equal(download.suggestedFilename(),`${frame}-${portrait}.png`);
     const file=path.join(evidence,`${width}-${download.suggestedFilename()}`);
     await download.saveAs(file);
     const png=sharp(file), meta=await png.metadata();
     assert.equal(meta.format,"png");assert.equal(meta.width,640);assert.equal(meta.height,896);
     const stats=await png.stats();
     assert.ok(stats.channels.slice(0,3).some(channel=>channel.stdev>10),"image looks blank");
     const raw=await png.ensureAlpha().raw().toBuffer();
     if(frame==="egypt"){
       // Sample fully outside the upper shoulders and lower corners, plus interior points
       // in the 2× downloaded bitmap. An empty shot cannot pass the interior samples.
       const alpha=(x,y)=>raw[(y*640+x)*4+3];
       for (const [x,y] of [[92,7],[547,7],[8,886],[632,886]]) assert.equal(alpha(x,y),0,`protruding paint at ${x},${y}`);
       for (const [x,y] of [[220,7],[420,7],[160,886],[480,886]]) assert.equal(alpha(x,y),255,`missing art at ${x},${y}`);
       if(maskBottom!==null){
        let yGold=Infinity, gold=0;
        for(let y=1;y<896;y++)for(let x=205;x<480;x++){
         const px=(y*640+x)*4;
         if(raw[px+3]>=240 && Math.abs(raw[px]-189)+Math.abs(raw[px+1]-156)+Math.abs(raw[px+2]-82)<=6){
          gold++; yGold=Math.min(yGold,y);
         }
        }
        assert.ok(gold>100,"disk core is not visible in the PNG");
        assert.ok(yGold-maskBottom*2>=12,`PNG disk overlaps or touches mask: viewport ${width} gap ${yGold-maskBottom*2}`);
        console.log(JSON.stringify({width,fallbackPngGapRasterPx:+(yGold-maskBottom*2).toFixed(1),goldPixels:gold}));
       }
     }
     buffers.set(frame+"-"+portrait,raw);
     data.files.push({name:path.basename(file),bytes:(await require("node:fs/promises").stat(file)).size,meanRgb:stats.channels.slice(0,3).map(x=>Math.round(x.mean))});
    }
    for(const frame of ["corsair","egypt"]){
     const x=buffers.get("modern-"+portrait),y=buffers.get(frame+"-"+portrait);
     let different=0;
     for(let p=0;p<x.length;p+=4){
      if(Math.abs(x[p]-y[p])+Math.abs(x[p+1]-y[p+1])+Math.abs(x[p+2]-y[p+2])>30)different++;
     }
     assert.ok(different>640*896*0.02,`${frame} failed to paint relative to modern`);
     data.files.find(f=>f.name===`${width}-${frame}-${portrait}.png`).pctDifferentFromModern=(100*different/(640*896)).toFixed(2);
    }
   }
   assert.deepEqual([...external],[]);
   console.log(JSON.stringify(data));
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
