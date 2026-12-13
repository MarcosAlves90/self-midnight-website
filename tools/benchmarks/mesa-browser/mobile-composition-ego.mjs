// Use only fictional fixture rooms. No hosted tables or real user accounts.
const { strict: assert } = await import("node:assert");
const { mkdir } = await import("node:fs/promises");
const { space, port, baselinePort, evidence } = mobileCompositionOptions;
const p = (await taskSpace(space)).page("p1");
if (evidence) await mkdir(evidence, { recursive: true });
const bar = '[data-tabletop-zone="mobile-commands"]';
const board = "[data-map-viewport]";
const panel = "[data-mobile-panel-layout]";
const command = (key) => '[data-tabletop-mobile-command="' + key + '"]';
const shot = async (name) => { if (evidence) await p.screenshot({ path: evidence + "/" + name + ".png" }); };
const wait = (fn, arg) => p.waitForFunction(fn, arg, { timeout: 7000 });
async function size(w, h, touch) {
  await p.cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, mobile: touch, deviceScaleFactor: 1 });
  await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: touch });
}
async function open(port, width, height, touch, extra = "") {
  await size(width, height, touch);
  await p.cdp("Page.bringToFront", {});
  await p.goto("http://127.0.0.1:" + port
    + "/tools/benchmarks/mesa-browser/regression.html?immersiveNavigation=1&positionControls=1&preferences=1&trayLibrary=1&room="
    + crypto.randomUUID() + extra);
  await p.waitForSelector(board);
  await wait(({width,height}) => innerWidth === width && innerHeight === height && window.mesaRegression?.preferenceReads > 0, {width,height});
  await p.waitForSelector("[data-map-art-image]");
}
const visiblePanels = () => p.evaluate(sel => [...document.querySelectorAll(sel)]
  .filter(e => !e.hidden && !e.inert && e.getClientRects().length)
  .map(e => e.dataset.mobilePanelLayout), panel);
const mapArea = () => p.evaluate(selector => {
  const map = document.querySelector(selector);
  const bounds = map.getBoundingClientRect();
  let free = 0, samples = 0;
  for (let x = bounds.left + 4; x < bounds.right; x += 8) {
    for (let y = bounds.top + 4; y < bounds.bottom; y += 8) {
      const node = document.elementFromPoint(x, y);
      samples++;
      if (map.contains(node) && (!node.closest("[data-map-control],[data-tabletop-zone]") ||
          node.closest("[data-encounter-token],[data-art-select-key],[data-scene-marker-surface]"))) free++;
    }
  }
  return { free, samples, share:free/samples };
}, board);

for (const [width,height,touch] of [[320,568,true], [390,844,true], [430,932,true],
  [844,390,true], [768,1024,false], [1440,900,false]]) {
  const key = width + "x" + height;
  let before;
  if (baselinePort) {
    await open(baselinePort,width,height,touch);
    before = await mapArea();
    if (touch) await shot(key + "-before");
  }
  await open(port,width,height,touch);
  if (touch) {
    await p.waitForSelector(bar);
    await wait(() => !document.querySelector('[data-tabletop-zone="play"]')?.getClientRects().length);
    const after = await mapArea();
    if (before) assert(after.share > before.share, JSON.stringify({key,before,after}));
    assert.deepEqual(await visiblePanels(), []);
    await shot(key + "-after");
    for (const destination of ["play","pieces","tools","camera","scene"]) {
      await p.click(command(destination));
      await wait(({panel,destination}) => document.querySelectorAll(panel+":not([hidden])").length===1 &&
        !!document.querySelector(panel+'[data-mobile-panel-layout="'+destination+'"]:not([hidden])'),{panel,destination});
      assert.deepEqual(await visiblePanels(), [destination]);
    }
    await p.focus(command("scene"));
    await p.keyboard.press("Escape");
    await wait(sel=>!document.querySelector(sel+":not([hidden])"),panel);
    const bounds = await p.evaluate(sel=>[...document.querySelectorAll(sel+" button")].map(el=>{
      const r=el.getBoundingClientRect();
      return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&
        el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),bar);
    assert.deepEqual(bounds,[true,true,true,true,true]);
    console.log(JSON.stringify({width,height,touch,before,after,exclusivePanels:true,escape:true,touchTargets:true}));
  } else {
    assert.equal(await p.evaluate(sel=>!!document.querySelector(sel),bar), false);
    assert.equal(await p.evaluate(()=>document.querySelector('[data-tabletop-zone="play"]').getClientRects().length>0),true);
    console.log(JSON.stringify({width,height,touch,desktopRailPreserved:true}));
  }
}

await open(port,390,844,true);
const pieces = command("pieces");
await p.click(pieces);
await p.click('loc=role:button[name="Personagens"]');
const search = 'input[aria-label="Buscar peças"]';
await p.waitForSelector(search);
await p.fill(search,"Fict");
await p.click(command("camera"));
await p.click(pieces);
assert.equal(await p.evaluate(s=>document.querySelector(s).value,search),"Fict");
await p.fill(search,"");
const first='[aria-label^="Posicionar Aventurante"]';
await p.waitForSelector(first);
await p.focus(first); await p.keyboard.press("Enter");
await wait(s=>document.activeElement.matches(s)&&!!document.querySelector("[data-mobile-placement]"),board);
assert.deepEqual(await visiblePanels(),[]);
await p.keyboard.press("Escape");
await wait(s=>document.activeElement.matches(s)&&!document.querySelector("[data-mobile-placement]"),pieces);
assert.equal(await p.evaluate(()=>window.mesaRegression.libraryPlacements.length),0);
await p.click(pieces);
await p.waitForSelector(first);
await p.focus(first); await p.keyboard.press("Enter");
await wait(s=>document.activeElement.matches(s),board);
await p.keyboard.press("ArrowRight");
await p.keyboard.press("ArrowDown");
await p.keyboard.press("ArrowDown");
await p.keyboard.press("Enter");
await wait(()=>window.mesaRegression.libraryPlacements.length===1);
await p.click(command("tools"));
await p.click('loc=role:button[name="Selecionar várias"]');
await wait(sel=>!document.querySelector(sel+":not([hidden])"),panel);
await p.waitForSelector('[data-tabletop-group-controls] button[aria-pressed="true"]');
await p.click('loc=role:button[name="Sair da seleção múltipla"]');
assert.equal(await p.evaluate(()=>!!document.querySelector('[data-tabletop-group-controls]')),false);
await p.evaluate(()=>window.mesaRegression.rejectFixtureText());
const notice='[data-tabletop-zone="text-notice"]';
await p.waitForSelector(notice+' [role="alert"]');
assert(await p.evaluate(sel=>{
  const el=document.querySelector(sel), r=el.getBoundingClientRect(), retry=el.querySelector("button");
  const rr=retry.getBoundingClientRect();
  return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&
    el.textContent.includes("não tem acesso")&&retry.contains(document.elementFromPoint(rr.x+rr.width/2,rr.y+rr.height/2));
},notice));
await shot("390-denied-text");
await p.click('loc=role:button[name="Reconectar textos"]');
await p.waitForSelector(notice,{state:"hidden"});
console.log(JSON.stringify({libraryQuerySurvives:true,keyboardPlacement:true,cancelRestoresFocus:true,cursorMulti:true,accessWarningAndRetry:true}));

await open(port,390,844,true,"&sidebar=1&sidebarCombat=1&mobilePageErrors=1");
const combat='[data-tabletop-zone="mobile-combat"]';
await p.waitForSelector(combat);
await p.waitForSelector(combat+' button[aria-label="Próximo turno"]');
const nextTurn='button[aria-label="Próximo turno"]';
assert.equal(await p.evaluate(s=>document.querySelectorAll(s).length,nextTurn),1);
await shot("390-combat-gm");
await p.evaluate(()=>{window.mesaRegression.failWrite=true;window.mesaRegression.hold("write");});
const revision=await p.evaluate(()=>window.mesaRegression.canonicalVersion);
await p.click(combat+" "+nextTurn);
const feedback='[data-tabletop-zone="mobile-feedback"]';
await p.waitForSelector(feedback+' [role="status"]');
assert.deepEqual(await visiblePanels(),[]);
await p.evaluate(()=>window.mesaRegression.release("write"));
await p.waitForSelector(feedback+' [role="alert"]');
assert.equal(await p.evaluate(()=>window.mesaRegression.canonicalVersion),revision);
await shot("390-rejected-advance-with-jogo-closed");
await p.evaluate(()=>{window.mesaRegression.failWrite=false;});
await p.click(combat+" "+nextTurn);
await wait(v=>window.mesaRegression.canonicalVersion>v,revision);
await p.waitForSelector(feedback,{state:"hidden"});
await p.focus(combat+" "+nextTurn);
await size(1440,900,false);
await p.waitForSelector(bar,{state:"hidden"});
await wait(s=>document.activeElement.matches(s)&&!!document.activeElement.closest('[data-tabletop-zone="play"]'),nextTurn);
await size(390,844,true);
await p.waitForSelector(combat+" "+nextTurn);
await wait(s=>document.activeElement.matches(s)&&!!document.activeElement.closest('[data-tabletop-zone="mobile-combat"]'),nextTurn);
console.log(JSON.stringify({rejectedAdvanceVisible:true,pendingVisible:true,retryCommitted:true,focusAcrossMobileDesktopMobile:true}));
await open(port,390,844,true,"&role=player&sidebar=1&sidebarCombat=1&sidebarReaction=1");
await p.waitForSelector(combat);
assert.equal(await p.evaluate(s=>!!document.querySelector(s+' button[aria-label="Próximo turno"]'),combat),false);
console.log(JSON.stringify({combatStatus:true,oneAuthorizedAdvance:true,unauthorizedAdvanceAbsent:true}));


await open(port,390,844,true,"&stickyNotes=1");
await p.evaluate(()=>{
  window.mobileMoveInput=[];
  for(const name of ["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture"]) {
    document.addEventListener(name,e=>window.mobileMoveInput.push([name,e.clientX,e.clientY,
      e.target.closest("[data-scene-marker-id]")?.getAttribute("data-scene-marker-id"),e.target.tagName]),true);
  }
});
const note='[data-scene-marker-id="note"] [data-scene-marker-surface]';
for (let i=0;i<2;i++) {
  const move=await p.evaluate(sel=>{
    const el=document.querySelector(sel),r=el.getBoundingClientRect(), map=document.querySelector("[data-map-viewport]");
    const steps=[[-72,0],[72,0],[0,-72],[0,72]];
    const bounds=map.getBoundingClientRect();
    let best;
    for(let y=Math.max(bounds.top+8,r.top+8);y<Math.min(bounds.bottom-8,r.bottom-8);y+=8) {
      for(let x=Math.max(bounds.left+8,r.left+8);x<Math.min(bounds.right-8,r.right-8);x+=8) {
        if(!el.contains(document.elementFromPoint(x,y)))continue;
        for(const [dx,dy] of steps) {
          const hit=document.elementFromPoint(x+dx,y+dy);
          if(!map.contains(hit))continue;
          if(hit.closest("[data-scene-marker-surface],[data-map-art-image-surface],[data-encounter-token]")||
            (!hit.closest("[data-map-control],button")&&hit.closest("[data-map-grid]"))) {
            const score=Math.hypot(x-(r.left+r.right)/2,y-(r.top+r.bottom)/2);
            if(!best||score<best.score)best={x,y,dx,dy,score};
          }
        }
      }
    }
    if(!best)throw Error("No exposed marker drag path: "+JSON.stringify(r.toJSON()));
    return best;
  },note);
  const point={x:move.x,y:move.y,id:81+i};
  await p.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
  await p.cdp("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{...point,x:move.x+move.dx,y:move.y+move.dy}]});
  await p.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await wait(n=>window.mesaRegression.sceneWrites.filter(w=>w.type==="move-scene-marker").length===n,i+1)
    .catch(async error=>{
      console.error({move,input:await p.evaluate(()=>window.mobileMoveInput),state:await p.evaluate(()=>({
        writes:window.mesaRegression.sceneWrites,previews:window.mesaRegression.previews,
        selected:document.querySelector('[data-scene-marker-id="note"] button')?.getAttribute("aria-pressed"),
      }))});
      throw error;
    });
  await wait(()=>!document.querySelector('[data-scene-marker-id="note"]')?.closest("[data-map-drag-preview]"));
}
assert(await p.evaluate(()=>[...document.querySelectorAll("[role=status].sr-only")].some(e=>e.textContent==="Posição atualizada.")));
assert.equal(await p.evaluate(()=>[...document.querySelectorAll("[data-sonner-toast]")].filter(e=>e.textContent.includes("Posição atualizada")).length),0);
console.log(JSON.stringify({verifiedMobileMarkerMoves:2,routineToasts:0,liveAnnouncement:true}));

await open(port,390,844,true);
const caption='[data-map-text-label="caption"]';
const field='[data-map-text-editor] textarea';
await p.dblclick(caption);
await p.waitForSelector(field);
await p.fill(field,"Rascunho fictício preservado");
await p.click(command("camera"));
await p.click('loc=role:button[name="Ajustes do mapa"]');
const settings='[data-tabletop-panel-dock][data-position="camera"]';
const settingsClose=settings+' button[aria-label="Fechar ajustes do mapa"]';
await p.waitForSelector(settingsClose);
await p.focus(settingsClose);
await size(1440,900,false);
await p.waitForSelector(bar,{state:"hidden"});
await wait(s=>document.activeElement.matches(s),settingsClose);
await size(390,844,true);
await p.waitForSelector(bar);
await wait(s=>document.activeElement.matches(s),settingsClose);
await p.click(settingsClose);
await p.waitForSelector(settingsClose,{state:"hidden"});
assert.equal(await p.evaluate(s=>document.querySelector(s)?.value,field),"Rascunho fictício preservado");
assert.equal(await p.evaluate(()=>window.mesaRegression.textWrites.length),0);
await p.click(command("camera"));
await size(390,480,true);
await wait(()=>innerHeight===480);
assert.equal(await p.evaluate(s=>document.querySelector(s)?.value,field),"Rascunho fictício preservado");
await size(844,390,true);
await wait(()=>innerWidth===844&&innerHeight===390);
assert.equal(await p.evaluate(s=>document.querySelector(s)?.value,field),"Rascunho fictício preservado");
assert(await p.evaluate(sel=>{
  const a=document.querySelector(sel).getBoundingClientRect();
  const b=document.querySelector("[data-map-text-toolbar]").getBoundingClientRect();
  return a.left>=0&&a.right<=innerWidth+1&&a.top>=0&&a.bottom<=innerHeight+1&&b.top>=0&&b.bottom<=innerHeight+1;
},field));
await shot("844-edit-after-height-and-rotation");
await p.focus(field); await p.keyboard.press("Escape");
await p.waitForSelector(field,{state:"hidden"});
assert.equal(await p.evaluate(()=>window.mesaRegression.textWrites.length),0);
console.log(JSON.stringify({draftSurvivesCommandBar:true,nestedCameraSettingsPreservesDraft:true,portalFocusAcrossBreakpoint:true,viewportHeightAndRotation:true,formattingInBounds:true,escapeDoesNotWrite:true}));
