// Exact-head, local synthetic regression for two exit-review edge cases.
const { strict:assert }=await import("node:assert");
const { mkdir }=await import("node:fs/promises");
const { space, actor="p1", port, evidence, original=false }=exitReviewOptions;
const task=await taskSpace(space), p=task.page(actor);
assert.equal((await task.tabs()).find(tab=>tab.label===actor)?.openedBy,"agent");
if(evidence)await mkdir(evidence,{recursive:true});
const shot=name=>evidence&&p.screenshot({path:evidence+"/"+name+".png"});
const wait=(fn,arg)=>p.waitForFunction(fn,arg,{timeout:18000});
const back='[data-tabletop-zone="application"] button[aria-label="Voltar à lista de mesas"]';
const busy='loc=role:alertdialog[name="Ainda há uma ação em andamento"]';
const stay='loc=role:button[name="Continuar na mesa"]';
const field='[data-map-text-editor] textarea';
const heading='loc=role:heading[name="Mesas fictícias"]';
async function open() {
  await p.cdp("Emulation.setDeviceMetricsOverride",{width:1440,height:900,mobile:false,deviceScaleFactor:1});
  await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:false});
  await p.goto("http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?immersiveNavigation=1&layerList=1&mesa=ficticia&room="+crypto.randomUUID(),{timeout:65000});
  await p.cdp("Page.bringToFront",{});
  await p.waitForSelector(back);
}
await open();
await p.click('button[aria-label="Lápis"]');
const inkTarget = '[data-map-art-hit-area][aria-label^="Lápis no mapa"]';
await p.waitForSelector(inkTarget);
const point = await p.evaluate(s => {
  const layer=document.querySelector(s);
  for(let y=230;y<620;y+=12)for(let x=475;x<1130;x+=20) {
    if ([0,22,43].every(dx=>document.elementFromPoint(x+dx,y)===layer)) return {x,y};
  }
  throw Error("No empty pencil surface");
},inkTarget);
await p.evaluate(()=>window.mesaRegression.hold("write"));
await p.cdp("Input.dispatchMouseEvent",{type:"mousePressed",x:point.x,y:point.y,button:"left",buttons:1,clickCount:1});
for(const dx of [12,25,41])await p.cdp("Input.dispatchMouseEvent",{type:"mouseMoved",x:point.x+dx,y:point.y,button:"left",buttons:1});
await p.cdp("Input.dispatchMouseEvent",{type:"mouseReleased",x:point.x+41,y:point.y,button:"left",buttons:0,clickCount:1});
await wait(()=>window.mesaRegression.pending("write")===1);
await p.click(back);
if(original){
  await p.waitForSelector(heading);
  await wait(()=>window.mesaRegression.strokeAborts===1);
  await p.evaluate(()=>window.mesaRegression.release("write"));
} else {
  await p.waitForSelector(busy);
  assert.equal(await p.evaluate(()=>window.mesaRegression.strokeAborts),0);
  await shot("pending-pencil-guard");
  await p.evaluate(()=>window.mesaRegression.release("write"));
  await wait(()=>[...document.querySelectorAll("[data-stroke-ink]")].length>=2);
  await p.click(stay);
  await wait(s=>document.activeElement?.matches(s),back);
  assert.equal(await p.evaluate(()=>window.mesaRegression.strokeAborts),0);
  await p.click(back);
  await p.waitForSelector(heading);
}
console.log(JSON.stringify({scenario:"held-pencil-exit",aborted:original,blockedUntilSettled:!original}));

await open();
await p.click('button[aria-label="Texto"]');
await p.keyboard.press("Enter");
await wait(s=>document.activeElement?.matches(s),field);
await p.fill(field,"Texto fictício aguardando gravação");
await p.evaluate(()=>window.mesaRegression.hold("write"));
await p.keyboard.press("Control+Enter");
await wait(()=>window.mesaRegression.pending("write")===1);
await p.click(back);
await p.waitForSelector(busy);
await p.evaluate(()=>window.mesaRegression.release("write"));
await wait(s=>!document.querySelector(s),field);
await p.click(stay);
await p.waitForSelector(busy,{state:"hidden"});
await wait(expectBack=>document.activeElement?.matches('[data-tabletop-exit]')===expectBack,!original);
const focus=await p.evaluate(()=>document.activeElement?.tagName);
assert.equal(focus,original?"BODY":"BUTTON");
await shot(original?"focus-before":"focus-restored");
console.log(JSON.stringify({scenario:"focused-exit-after-pending-editor-unmount",activeElement:focus,returnedToInvoker:!original}));
