// Timed browser check using fictional receipt transport; no real users or rolls.
const { strict: assert }=await import("node:assert");
const { mkdir }=await import("node:fs/promises");
const { randomUUID }=await import("node:crypto");
const {space,port,evidence,baseline=false}=diceOptions;
const p=(await taskSpace(space)).page("p1");
if(evidence)await mkdir(evidence,{recursive:true});
const dock='[data-tabletop-dice-dock]';
const stage=dock+' [data-dice-live="true"]';
const wait=(fn,arg)=>p.waitForFunction(fn,arg,{timeout:10000});
const faces=(count,offset=0)=>Array.from({length:count},(_,i)=>(i*7+offset)%20+1);
async function open(width,height,mobile,extra="",reduced=false){
  await p.cdp("Page.bringToFront",{});
  await p.cdp("Emulation.setDeviceMetricsOverride",{width,height,mobile,deviceScaleFactor:1});
  await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:mobile});
  await p.cdp("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:reduced?"reduce":"no-preference"}]});
  await p.goto("http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?preferences=1&room="+randomUUID()+"&preferenceRoom=dice-presentation"+extra,{timeout:26000});
  await wait(()=>document.visibilityState==="visible"&&window.mesaRegression?.layerReads>0);
  await p.evaluate(dock=>{
    const canvasRecords=new WeakMap();
    const trace=window.egoDiceTrace={rolls:[],mounts:[]};
    const seenMounts=new WeakSet();
    const ctx=CanvasRenderingContext2D.prototype;
    const clear=ctx.clearRect;
    const fill=ctx.fillText;
    ctx.clearRect=function(...args){
      if(this.canvas.closest(dock)){
        const now=performance.now();
        let row=canvasRecords.get(this.canvas);
        if(!row){
          row={first:now,draws:0,canvas:this.canvas,last:now,glyphs:[]};
          canvasRecords.set(this.canvas,row);
          trace.rolls.push(row);
        }
        row.last=now; row.draws++; row.glyphs=[];
      }
      return clear.apply(this,args);
    };
    ctx.fillText=function(text,...args){
      const row=canvasRecords.get(this.canvas);
      if(row)row.glyphs.push(Number(text));
      return fill.call(this,text,...args);
    };
    const sampleMount=()=>{
      const wrapper=document.querySelector(dock);
      const canvas=wrapper?.querySelector("canvas");
      if(!canvas||seenMounts.has(canvas))return;
      seenMounts.add(canvas);
      const r=wrapper.getBoundingClientRect();
      const safe=document.querySelector("[data-tabletop-safe-frame]").getBoundingClientRect();
      const tray=document.querySelector('[data-tabletop-zone="pieces"]').getBoundingClientRect();
      trace.mounts.push({
        opacity:getComputedStyle(wrapper).opacity,
        withinSafe:r.left>=safe.left-1&&r.right<=safe.right+1&&r.top>=safe.top-1&&r.bottom<=safe.bottom+1,
        clearOfTray:r.right<=tray.left+1||r.left>=tray.right-1||r.bottom<=tray.top+1||r.top>=tray.bottom-1,
      });
    };
    const sample=()=>{
      sampleMount();
      for(const row of trace.rolls) if(!row.canvas.isConnected&&!row.removed)row.removed=performance.now();
    };
    new MutationObserver(sample).observe(document.body,{childList:true,subtree:true});
  },dock);
}
const readRoll=i=>p.evaluate(i=>{
  const row=window.egoDiceTrace.rolls[i];
  if(!row)return null;
  const {first,last,draws,glyphs,removed,canvas}=row;
  return {first,last,draws,glyphs,removed,canvasHeight:canvas.height};
},i);
const noWrites=()=>p.evaluate(()=>{
  const t=window.mesaRegression;
  return [t.writes,t.artWrites,t.layerWrites,t.preferenceWrites].every(xs=>xs.length===0);
});
async function roll(f,i){
  await wait(()=>window.mesaRegression.diceReceiptReads>0);
  await p.evaluate(f=>window.mesaRegression.rollDice(f),f);
  await wait(i=>window.egoDiceTrace.rolls[i]?.draws>=1,i);
  await p.waitForSelector(stage);
  await wait(i=>{
    const row=window.egoDiceTrace.rolls[i];
    return row?.draws>=1&&performance.now()-row.last>100;
  },i);
  return readRoll(i);
}
const tray='[data-tabletop-zone="pieces"]';
async function trayMode(mode){
  if(!mode)return;
  const selector=tray+(baseline?(mode==="expanded"?' button[aria-label="Expandir bandeja"]':' button[aria-controls="table-pieces-body"]'):' button[data-piece-toggle]');
  if (!baseline && mode === "closed") {
    await p.focus(selector);
    await p.keyboard.press("Enter");
    await wait(s=>document.querySelector(s)?.dataset.trayMode==="expanded",tray);
  }
  await p.focus(selector);
  await p.keyboard.press("Enter");
  await wait(({tray,mode})=>document.querySelector(tray)?.dataset.trayMode===mode,{tray,mode});
}
for(const [width,height,mobile,count,trayState] of [
  [1440,900,false,1,"closed"],[390,844,true,3,null],
  [320,568,true,25,"expanded"],[844,390,true,128,"expanded"],
  ...(baseline ? [] : [[320,568,true,128,"expanded"]]),
]){
  await open(width,height,mobile);
  await trayMode(trayState);
  const f=faces(count);
  const settled=await roll(f,0);
  assert.deepEqual(settled.glyphs,f.slice(0,6));
  assert.equal(settled.canvasHeight,count<4?56:112);
  const geometry=await p.evaluate(({stage,dock})=>{
    const r=document.querySelector(stage).getBoundingClientRect();
    const a=document.querySelector("[data-tabletop-safe-frame]").getBoundingClientRect();
    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    const controls=[...document.querySelectorAll('[data-tabletop-zone="play"],[data-tabletop-zone="pieces"],[data-tabletop-zone="tools"],[data-tabletop-zone="camera"],[data-tabletop-zone="selection"],[data-tabletop-group-controls],[data-tabletop-panel-dock]')];
    return {left:r.left,top:r.top,width:r.width,height:r.height,shown:getComputedStyle(document.querySelector(dock)).opacity==="1",
      safe:r.left>=a.left-1&&r.top>=a.top-1&&r.right<=a.right+1&&r.bottom<=a.bottom+1,
      clear:controls.every(e=>{const c=e.getBoundingClientRect();return !c.width||!c.height||getComputedStyle(e).visibility==="hidden"||r.right<=c.left+1||r.left>=c.right-1||r.bottom<=c.top+1||r.top>=c.bottom-1;}),
      passesInput:!hit?.closest(dock),staticFaces:[...document.querySelectorAll(stage+' [data-die-face]')].map(e=>Number(e.textContent)),
    };
  },{stage,dock});
  assert.deepEqual(geometry.staticFaces,f.slice(6));
  assert.equal(geometry.passesInput,true);
  if(!baseline){
    assert.equal(geometry.shown,true,JSON.stringify(geometry));
    assert.equal(geometry.safe,true,JSON.stringify(geometry));
    assert.equal(geometry.clear,true,JSON.stringify(geometry));
    if(width===1440)assert(geometry.left<60&&geometry.top>740);
  }
  if(evidence)await p.screenshot({path:evidence+"/"+width+"x"+height+"-"+count+"-faces.png"});
  await wait(()=>!!window.egoDiceTrace.rolls[0]?.removed);
  const end=await readRoll(0);
  const motionMs=Math.round(end.last-end.first), settledMs=Math.round(end.removed-end.last);
  if(!baseline){assert(motionMs>=850&&motionMs<=1400,{motionMs});assert(settledMs>=1500&&settledMs<2550,{settledMs});}
  assert.equal(await noWrites(),true);
  console.log(JSON.stringify({viewport:width+"x"+height,count,tray:trayState??"compact",motionMs,settledMs,
    animated:Math.min(count,6),...geometry,staticFaces:geometry.staticFaces.length,noWrites:true}));
}
if(!baseline){
  await open(1440,900,false);
  const a=await roll(faces(3),0);
  const b=await roll(faces(3,5),1);
  assert.deepEqual(b.glyphs,faces(3,5));
  assert(b.first<a.last+1800,"second animation starts during the first reading window");
  await wait(()=>!!window.egoDiceTrace.rolls[1]?.removed);
  const second=await readRoll(1);
  assert(second.removed-second.last>=1500);
  assert.equal(await noWrites(),true);
  console.log(JSON.stringify({case:"consecutive authorized receipts",animated:2,secondSettledMs:Math.round(second.removed-second.last),noWrites:true}));
  await open(844,390,true);
  await trayMode("expanded");
  await roll(faces(1),0);
  const large=await roll(faces(128),1);
  assert.deepEqual(large.glyphs,faces(128).slice(0,6));
  const mounts=await p.evaluate(()=>window.egoDiceTrace.mounts);
  console.log(JSON.stringify({case:"small-to-large receipt during reading",replacementMount:mounts[1]}));
  assert.equal(mounts[1]?.opacity,"0","replacement must not show previous receipt's coordinates");
  const largeVisible=await p.evaluate(dock=>{
    const pop=document.querySelector(dock),r=pop.getBoundingClientRect();
    const tray=document.querySelector('[data-tabletop-zone="pieces"]').getBoundingClientRect();
    return getComputedStyle(pop).opacity==="1"&&(r.right<=tray.left+1||r.left>=tray.right-1||r.bottom<=tray.top+1||r.top>=tray.bottom-1);
  },dock);
  assert.equal(largeVisible,true);
  await roll(faces(1,4),2);
  const downsized=await p.evaluate(()=>window.egoDiceTrace.mounts[2]);
  assert.equal(downsized?.opacity,"0","smaller replacement also awaits its own measurement");
  assert.equal(await noWrites(),true);
  for(const [params,reduced] of [["&diceOptOut",false],["&dicePrivate",false],["",true]]){
    await open(390,844,true,params,reduced);
    const initialReads=await p.evaluate(()=>window.mesaRegression.diceReceiptReads);
    await p.evaluate(f=>window.mesaRegression.rollDice(f),faces(3));
    if(params==="&dicePrivate")await wait(i=>window.mesaRegression.diceReceiptReads>i,initialReads);
    await wait(()=>new Promise(resolve=>setTimeout(()=>resolve(!document.querySelector('[data-tabletop-dice-dock]')),260)));
    assert.equal(await p.evaluate(()=>window.egoDiceTrace.rolls.length),0);
    assert.equal(await noWrites(),true);
    console.log(JSON.stringify({case:params.slice(1)||"reduced motion",animated:0,noWrites:true}));
  }
  await open(1440,900,false);
  await roll(faces(1),0);
  await p.evaluate(()=>dispatchEvent(new Event("offline")));
  await p.waitForSelector(dock,{state:"hidden"});
  await p.evaluate(()=>dispatchEvent(new Event("online")));
  await wait(()=>new Promise(resolve=>setTimeout(()=>resolve(!document.querySelector('[data-tabletop-dice-dock]')),280)));
  assert.equal(await p.evaluate(()=>window.egoDiceTrace.rolls.length),1);
  console.log(JSON.stringify({case:"offline during reading",dismissed:true,replayed:false}));
}
