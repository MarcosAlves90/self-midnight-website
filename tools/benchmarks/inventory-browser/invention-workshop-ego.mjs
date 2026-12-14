const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const evidence = "/tmp/midnight-606-ego";
await mkdir(evidence, { recursive: true });
const task = await taskSpace("Midnight 606 workshop review QA");
const p = task.page("p1");
console.log({ space: task.id });
const role = (kind, name) => `loc=role:${kind}[name="${name}"]`;
const open = async (mode = "purchase") => {
  const setup = mode === "draft" ? "&workshopEmpty=1" : mode === "review" ? "&workshopReview=1" : "";
  await p.goto(`https://127.0.0.1:19763/tools/benchmarks/inventory-browser/?workshop=1${setup}&role=owner&room=${randomUUID()}`, { timeout: 22000 });
  await p.click(role("button", "Abrir oficina"));
  await p.selectOption(role("combobox", "Mesa da oficina"), "synthetic-606");
};
await p.cdp("Security.setIgnoreCertificateErrors", { ignore: true });
try {
  for (const [width, height, mobile] of [[1440,900,false], [390,844,true], [320,690,true]]) {
    await p.cdp("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor: 1 });
    await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    await open();
    const purchase = role("button", "Adquirir por 8 PP");
    await p.waitForSelector(purchase);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await p.evaluate(() => document.body.innerText.includes("falha de projeto secreta")), false);
    await p.evaluate(() => [...document.querySelectorAll("button")].find((button) =>
      button.textContent.includes("Adquirir por 8 PP")).scrollIntoView({ block: "center", behavior: "instant" }));
    await p.screenshot({ path: `${evidence}/${width}-conversion-review.png` });
    await p.click(purchase);
    await p.waitForFunction(() => document.body.innerText.includes("Dispositivo no Inventário por 8 PP"));
    assert.deepEqual(await p.evaluate(() => window.inventionWorkshopFixture.commands), [{
      actorId: "actor", expectedVersion: 4, projectId: "synthetic-project",
      action: "purchase-permanent", expectedPoints: 8, expectedSheetVersion: 1, expectedMode: "normal",
    }]);
    assert.equal(await p.evaluate(() => document.body.innerText.includes("Disponível nesta cena")), false);
    assert.equal(await p.evaluate(() => window.inventoryFixture.writes), 0);
    console.log({ width, ownerConsent: true, purchaseRequests: 1, directInventoryWrites: 0 });
  }
  await p.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
  await open("draft");
  await p.click(role("button", "Compor receita"));
  await p.fill(role("textbox", "Nome do poder"), "Receita fictícia de Imunidade");
  await p.click(role("button", "Ir para efeitos"));
  await p.click(role("button", "Adicionar efeito"));
  await p.fill(role("searchbox", "Buscar efeitos"), "imunidade");
  await p.click(role("button", "Adicionar Imunidade"));
  await p.click(role("button", "Imunidade"));
  await p.click(role("button", "Configuração do efeito"));
  await p.fill(role("spinbutton", "Graduação"), "10");
  await p.click(role("button", "Concluir"));
  await p.click(role("button", "Usar no rascunho"));
  await p.waitForFunction(() => document.body.innerText.includes("10 PP para construção, sem Removível"));
  assert.ok(await p.evaluate(() => document.body.innerText.includes("Preparação: CD 20 · 10 h") &&
    document.body.innerText.includes("Execução: CD 20 · 40 h") &&
    document.body.innerText.includes("Improviso: CD 25 · 10 rodadas")));
  assert.deepEqual(await p.evaluate(() => window.inventionWorkshopFixture.commands), []);
  await p.evaluate(() => [...document.querySelectorAll("button")].find((button) =>
    button.textContent.includes("Enviar receita para o GM")).scrollIntoView({ block: "center", behavior: "instant" }));
  await p.screenshot({ path: `${evidence}/390-recipe-draft.png` });
  await p.click(role("button", "Enviar receita para o GM"));
  await p.waitForFunction(() => document.body.innerText.includes("Aguardando revisão do GM"));
  assert.deepEqual(await p.evaluate(() => {
    const requests = window.inventionWorkshopFixture.commands;
    return [requests.length, requests[0].action, requests[0].candidate.rank, window.inventoryFixture.writes];
  }), [1, "submit-recipe", 10, 0]);
  console.log({ width: 390, authoredRecipe: true, correctWorkPlan: true, noWritesBeforeProposal: true,
    directInventoryWrites: 0 });
  await open("review");
  await p.waitForFunction(() => document.body.innerText.includes("Apenas na cena fictícia de treino"));
  assert.ok(await p.evaluate(() => document.body.innerText.includes("Limitado · graduação 1 · Imunidade") &&
    document.body.innerText.includes("Descritores do efeito: Escudo de ensaio")));
  await p.click(role("checkbox", "Oferecer improvisação com consentimento do dono"));
  await p.waitForFunction(() => document.body.innerText.includes("10 rodadas · CD 25"));
  await p.evaluate(() => [...document.querySelectorAll("button")].find((button) =>
    button.textContent.trim() === "Oferecer improvisação").scrollIntoView({ block: "center", behavior: "instant" }));
  await p.screenshot({ path: `${evidence}/390-rush-review.png` });
  await p.click(role("button", "Oferecer improvisação"));
  await p.waitForSelector(role("button", "Recusar improvisação sem gastar"));
  assert.deepEqual(await p.evaluate(() => {
    const commands = window.inventionWorkshopFixture.commands;
    return [commands.length, commands[0].action, commands[0].rush, window.inventoryFixture.writes];
  }), [1, "approve-recipe", true, 0]);
  console.log({ width: 390, gmScopeVisible: true, rushOffered: true, noOwnerDebitAtOffer: true });
} finally {
  await p.cdp("Security.setIgnoreCertificateErrors", { ignore: false });
}
