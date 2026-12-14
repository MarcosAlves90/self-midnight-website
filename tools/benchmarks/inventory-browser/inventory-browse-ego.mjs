const { strict:assert }=await import("node:assert");
const { randomUUID }=await import("node:crypto");
const { mkdir }=await import("node:fs/promises");
const evidence="/tmp/midnight-608-ego";
await mkdir(evidence,{recursive:true});
const t=await taskSpace("Midnight 608 inventory QA"),p=t.page("p1");
await p.cdp("Page.bringToFront",{});
console.log({space:t.id});
const role=(tag,name)=>`loc=role:${tag}[name="${name}"]`;
const open=(query,room=randomUUID())=>p.goto(
  `https://127.0.0.1:19766/tools/benchmarks/inventory-browser/?${query}&role=owner&room=${room}`,{timeout:22000});
await p.cdp("Security.setIgnoreCertificateErrors",{ignore:true});
// Vite's large module graph can fill the default 250-entry resource timing buffer.
const timing = await p.cdp("Page.addScriptToEvaluateOnNewDocument", {
  source: "performance.setResourceTimingBufferSize(3000);",
});
try {
 for (const [w,h,mobile] of [[1440,900,false],[820,1024,true],[844,390,true],[390,844,true],[320,690,true]]) {
   await p.cdp("Emulation.setDeviceMetricsOverride",{width:w,height:h,mobile,deviceScaleFactor:1});
   await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:mobile});
   const room=randomUUID();
   await open("browse=1&entities=1",room);
   await p.waitForSelector(role("heading","Kit médico manual"));
   await p.evaluate(()=>[...document.querySelectorAll('h3')].find(x=>x.textContent==="Kit médico manual")
     ?.scrollIntoView({block:"center",behavior:"instant"}));
   await p.waitForFunction(() => {
     const article = [...document.querySelectorAll("article")].find(x=>x.querySelector("h3")?.textContent==="Kit médico manual");
     return performance.getEntriesByType("resource").some((r)=>r.name.includes("/fixture-broken-image/")) &&
       !!article?.querySelector('[aria-hidden="true"] svg.lucide-wrench') && !article.querySelector("img");
   });
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await p.selectOption(role("combobox","Categoria"),"vehicle");
   await p.waitForSelector(role("heading","Carro de teste"));
   assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('li>article h3')].filter(x=>x.getBoundingClientRect().width).map(x=>x.textContent)),["Carro de teste"]);
   await p.click(role("button","Cards"));
   const query=role("searchbox","Buscar itens");
   await p.fill(query,"frota inativa");
   await p.waitForSelector(role("button","Limpar filtros"));
   await p.click(role("button","Limpar filtros"));
   assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute("aria-label")),"Buscar itens");
   await p.selectOption(role("combobox","Categoria"),"device");
   await p.fill(query,"barreira sintetica");
   await p.waitForSelector(role("heading","Dispositivo sintético"));
   await p.evaluate(()=>[...document.querySelectorAll('summary')].find(x=>x.textContent.includes("Detalhes de Dispositivo sintético")).click());
   await p.waitForFunction(()=>document.body.innerText.includes("Nenhum PP adicional"));
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await p.evaluate(()=>[...document.querySelectorAll('h3')].find(x=>x.textContent==="Dispositivo sintético")?.scrollIntoView({block:"start",behavior:"instant"}));
   await p.screenshot({path:`${evidence}/${w}-cost-details.png`});
   await p.click(role("button","Fichas e constructos"));
   await p.click(role("button","Consultar constructos e companheiros"));
   await p.waitForSelector(role("link","Abrir ficha de Íris"));
   await p.click(role("button","Itens"));
   assert.deepEqual(await p.evaluate(()=>[
      document.querySelector('input[aria-label="Buscar itens"]').value,
      [...document.querySelectorAll("select")].find(x=>[...x.options].some(o=>o.value==="headquarters")).value,
      window.inventoryFixture.writes
   ]),["barreira sintetica","device",0]);
   await p.click(role("button","Editar Dispositivo sintético"));
   await p.waitForSelector(role("dialog","Editar item"));
   await p.fill("#asset-name","Rascunho sem alterar a busca");
   await p.click(role("button","Cancelar"));
   await p.waitForFunction(()=>!document.querySelector('[role="dialog"]')?.getBoundingClientRect().width);
   assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute("aria-label")),"Editar Dispositivo sintético");
   assert.equal(await p.evaluate(()=>window.inventoryFixture.writes),0);
   await open("browse=1",room);
   await p.waitForSelector(role("heading","Kit médico manual"));
   assert.equal(await p.evaluate(()=>[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==="Cards")?.getAttribute("aria-pressed")),"true");
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   console.log({w,categoryAndQuery:true,detail:true,draftAndFocus:true,preference:true,noOverflow:true,failedCoverFallback:true,writes:0});
 }
 await open("browse=1&browseLoading=1");
 await p.waitForSelector(role("heading","Inventário"));
 assert.equal(await p.evaluate(()=>document.querySelector('input[aria-label="Buscar itens"]').disabled),true);
 await p.evaluate(()=>window.inventoryFixture.finishLoading());
 await p.waitForSelector(role("heading","Kit médico manual"));
 await p.fill(role("searchbox","Buscar itens"),"kit medico");
 await p.click(role("button","Editar Kit médico manual"));
 await p.fill("#asset-name","Rascunho após conflito");
 await p.evaluate(()=>{window.inventoryFixture.failNextRevision=true;});
 await p.click(role("button","Salvar item"));
 await p.waitForFunction(()=>document.body.innerText.includes("A ficha mudou. Confira o rascunho antes de tentar novamente."));
 assert.equal(await p.evaluate(()=>document.querySelector("#asset-name").value),"Rascunho após conflito");
 await p.click(role("button","Cancelar"));
 await p.waitForSelector(role("heading","Kit médico manual"));
 assert.deepEqual(await p.evaluate(()=>[document.querySelector('input[aria-label="Buscar itens"]').value,
    window.inventoryFixture.writes, JSON.stringify(window.inventoryFixture.statuses)]),["kit medico",1,"[409]"]);
 console.log({loadingStable:true,conflictDraft:true,acceptedWrites:0});
 for (const [w,h,mobile] of [[1440,900,false],[320,690,true]]) {
   await p.cdp("Emulation.setDeviceMetricsOverride",{width:w,height:h,mobile,deviceScaleFactor:1});
   await p.cdp("Emulation.setTouchEmulationEnabled",{enabled:mobile});
   await open("fundedGroup=1");
   await p.waitForSelector(role("heading","Alternativa da campanha"));
   await p.evaluate(()=>[...document.querySelectorAll('li>article summary')].forEach(x=>x.click()));
   assert.ok(await p.evaluate(()=> {
     const text=document.body.innerText;
     return text.includes("Cota da ficha: 4 PE de 11 PE") &&
       text.includes("acréscimo no saldo da ficha: 0 PE") && text.includes("Cota da ficha: 3 PE de 11 PE") &&
       text.includes("7 de 0 pontos de equipamento usados") && !text.includes("têm custo diferente do cálculo");
   }));
   await p.evaluate(()=>[...document.querySelectorAll('h3')].find(x=>x.textContent==="Alternativa da campanha")
     ?.scrollIntoView({block:"center",behavior:"instant"}));
   await p.screenshot({path:`${evidence}/${w}-campaign-cost-details.png`});
   console.log({w,campaignBase:4,campaignAlternate:0,campaignContribution:3,writes:0});
 }
 await open("gearLifecycle=1&browse=1");
 await p.click(role("button","Em cena"));
 await p.click(role("button","Consultar estado em cena"));
 await p.waitForSelector(role("combobox","Mesa"));
 await p.selectOption(role("combobox","Mesa"),"synthetic-602");
 await p.waitForSelector(role("link","Abrir mesa"));
 assert.ok(await p.evaluate(()=> {
   const section=document.querySelector('[aria-label="Equipamentos em cena"]');
   const state=(name)=>[...section.querySelectorAll('dt')].find(x=>x.textContent===name)?.nextElementSibling?.textContent;
   return state("Dispositivo sintético")==="Disponível para a ficha" &&
     state("Dispositivo adquirido depois")==="Disponibilidade não confirmada no registro desta Mesa" &&
     section.innerText.includes("Consulta somente de leitura") && window.inventoryFixture.writes===0;
 }));
 await p.evaluate(()=>document.querySelector('[aria-label="Equipamentos em cena"]').scrollIntoView({block:"end",behavior:"instant"}));
 await p.screenshot({path:evidence+"/320-device-scene-availability.png"});
 console.log({sceneScope:true,frozenDeviceReady:true,laterAcquisitionUnconfirmed:true,writes:0});
} finally {
  if(timing?.identifier) await p.cdp("Page.removeScriptToEvaluateOnNewDocument",{identifier:timing.identifier});
  await p.cdp("Security.setIgnoreCertificateErrors",{ignore:false});
}
