// Local fictional dashboard shell, real application sidebar and tabletop code.
const { strict: assert } = await import("node:assert");
const { mkdir } = await import("node:fs/promises");
const { space, actor = "p1", peer = "p2", port, evidence, baseline = false } = immersiveOptions;
const task = await taskSpace(space), page = task.page(actor), other = task.page(peer);
for (const name of [actor,peer]) assert.equal((await task.tabs()).find(tab=>tab.label===name)?.openedBy,"agent");
if (evidence) await mkdir(evidence,{recursive:true});
const board='[data-map-viewport]', app='[data-tabletop-zone="application"]', rail='[data-tabletop-zone="play"]', scene='[data-tabletop-zone="navigation"]';
const back='button[aria-label="Voltar à lista de mesas"]', menu='button[aria-label="Mostrar ou ocultar menu"]', breadcrumb='[data-dashboard-breadcrumb]';
const label=(name)=>'loc=role:button[name="'+name+'"]';
const wait=(fn,arg,p=page)=>p.waitForFunction(fn,arg,{timeout:20000});
const shot=(name)=>evidence && page.screenshot({path:evidence+"/"+name+".png"});
const metrics=(p,width,height,mobile)=>p.cdp("Emulation.setDeviceMetricsOverride",{width,height,mobile,deviceScaleFactor:1})
  .then(()=>p.cdp("Emulation.setTouchEmulationEnabled",{enabled:mobile}));
const rect=(p,s)=>p.evaluate(sel=>document.querySelector(sel)?.getBoundingClientRect().toJSON(),s);
const url=(room=crypto.randomUUID())=>"http://127.0.0.1:"+port+"/tools/benchmarks/mesa-browser/regression.html?immersiveNavigation=1&layerList=1&stickyNotes=1&mesa=ficticia&room="+room;
const hidden=(selector)=>wait(s=>{const e=document.querySelector(s);return !!e&&getComputedStyle(e).display==="none";},selector);
const settle=()=>wait(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
const press=(s)=>page.click(s);
async function hit(s) {
  await wait(sel=>{
    const node=document.querySelector(sel), r=node?.getBoundingClientRect();
    return !!r&&node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  },s);
  const r = await rect(page,s);
  return {x:r.x+r.width/2,y:r.y+r.height/2};
}
async function tap(s) {
  const pt = await hit(s);
  await page.cdp("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[pt]});
  await page.cdp("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
}
for (const [width,height] of [[1440,900],[820,1180],[390,844],[320,568],[844,390]]) {
  const mobile=width<768 || height<=544;
  await metrics(page,width,height,mobile);
  await page.goto(url(),{timeout:65000});
  await page.cdp("Page.bringToFront",{});
  await page.waitForSelector(board);
  await settle();
  const map = await rect(page,board), head = await rect(page,breadcrumb);
  if (baseline) {
    assert.ok(head.height>0);
    assert.equal(await page.evaluate(s=>!!document.querySelector(s),app),false);
    await shot(width+"-tabletop-before");
    console.log(JSON.stringify({width,height,mapHeight:map.height,headerHeight:head.height}));
    continue;
  }
  await hidden(breadcrumb);
  await page.waitForSelector(app);
  const group=await rect(page,app), left=await rect(page,rail), right=await rect(page,scene);
  assert.equal(head.height,0);
  assert.ok(group.bottom<=left.top && group.left>=0 && group.top>=0 && group.right<=width && group.height>=44);
  if(right.width)assert.ok(group.right<=right.left || group.bottom<=right.top || group.top>=right.bottom);
  await hit(app+" "+back);
  await hit(app+" "+menu);
  assert.equal(await page.evaluate(s=>[...document.querySelectorAll(s)].filter(e=>e.getBoundingClientRect().height>0).length,back),1);
  const playToggle=rail+' button[aria-label="Expandir barra da mesa"]';
  await press(playToggle);
  await wait(s=>document.querySelector(s)?.getAttribute("data-collapsed")!=="true",rail);
  assert.ok((await rect(page,app)).bottom<=(await rect(page,rail)).top);
  await press(rail+' button[aria-label="Recolher barra da mesa"]');
  await shot(width+"-tabletop-after");
  if (mobile) await tap(app+" "+menu); else await press(app+" "+menu);
  await wait(s=>document.querySelector(s)?.getAttribute("aria-expanded")==="true",app+" "+menu);
  assert.ok(await page.evaluate(()=>!!document.querySelector("[data-fixture-application-sidebar]")));
  if(width<768) await page.keyboard.press("Escape");
  else {
    await page.focus(app+" "+menu);
    await page.keyboard.press("Enter");
  }
  await wait(s=>document.querySelector(s)?.getAttribute("aria-expanded")==="false",app+" "+menu);
  await hit(app+" "+back);
  if (mobile) await tap(app+" "+back); else {
    await page.focus(app+" "+back);
    await page.keyboard.press("Enter");
  }
  await page.waitForSelector("loc=role:heading[name=\"Mesas fictícias\"]");
  await wait(()=>document.activeElement?.textContent==="Mesas fictícias"&&!new URL(location.href).searchParams.has("mesa"));
  assert.ok((await rect(page,breadcrumb)).height>0);
  assert.equal(await page.evaluate(()=>window.mesaRegression.writes.length + window.mesaRegression.sceneWrites.length),0);
  if(width===1440)await shot("1440-list-restored");
  console.log(JSON.stringify({width,height,mapHeight:map.height,headerHeight:head.height,group,playRailBelow:true,sidebarReused:true,listFocus:true,headerRestored:true,noWrites:true}));
}
if (!baseline) {
  await metrics(page,1440,900,false);
  await page.goto(url()+"&missingTable=1",{timeout:65000});
  await page.waitForSelector("loc=role:heading[name=\"Mesas fictícias\"]");
  assert.ok((await rect(page,breadcrumb)).height>0);
  await page.goto(url(),{timeout:65000});
  await page.waitForSelector(app);
  await press(app+" "+menu);
  await wait(s=>document.querySelector(s)?.getAttribute("aria-expanded")==="true",app+" "+menu);
  await page.focus("[data-fixture-application-sidebar]");
  await page.keyboard.press("Enter");
  await page.waitForSelector("loc=role:heading[name=\"Outra página de teste\"]");
  assert.ok((await rect(page,breadcrumb)).height>0);
  await shot("1440-other-dashboard-page");
  const room=crypto.randomUUID();
  await metrics(other,1100,800,false);
  await other.goto(url(room)+"&role=player",{timeout:65000});
  await other.waitForSelector(board);
  await page.goto(url(room),{timeout:65000});
  await page.cdp("Page.bringToFront",{});
  await page.click('button[aria-label="Texto"]');
  await page.keyboard.press("Enter");
  const field='[data-map-text-editor] textarea';
  await wait(s=>document.activeElement?.matches(s),field);
  await page.fill(field,"Rascunho fictício sem salvar");
  await press(app+" "+back);
  await page.waitForSelector('loc=role:alertdialog[name="Voltar sem salvar o rascunho?"]');
  await shot("1440-draft-guard");
  assert.equal(await page.evaluate(()=>window.mesaRegression.textWrites.length),0);
  await page.click(label("Continuar na mesa"));
  await wait(s=>document.activeElement?.matches(s)&&document.activeElement.value==="Rascunho fictício sem salvar",field);
  await press(app+" "+back);
  await page.click(label("Voltar sem salvar"));
  await page.waitForSelector("loc=role:heading[name=\"Mesas fictícias\"]");
  assert.equal(await page.evaluate(()=>window.mesaRegression.textWrites.length),0);
  await other.waitForSelector(board);
  assert.equal(await other.evaluate(()=>window.mesaRegression.writes.length),0);
  console.log(JSON.stringify({scenario:"draft-exit",canceledRetainsDraft:true,explicitDiscard:true,peerStillOpen:true,noWrites:true}));
  await page.goto(url()+"&sidebarPending=1",{timeout:65000});
  await page.waitForSelector(app);
  await press(app+" "+back);
  await page.waitForSelector('loc=role:alertdialog[name="Ainda há uma ação em andamento"]');
  assert.equal(await page.evaluate(s=>!!document.querySelector(s),board),true);
  console.log(JSON.stringify({scenario:"guard-pending",retainedWorkspace:true}));
}
