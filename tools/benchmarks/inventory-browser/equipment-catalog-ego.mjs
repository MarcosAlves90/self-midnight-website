const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { port = 19760, spaceName = "Midnight 603 catalog QA", evidence = "/tmp/midnight-603-ego" } =
  typeof catalogOptions === "undefined" ? {} : catalogOptions;
if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw Error("Invalid loopback port");
await mkdir(evidence, { recursive: true });
const task = await taskSpace(spaceName);
const p = task.page("p1");
console.log({ space: task.id });
const role = (kind, name) => `loc=role:${kind}[name="${name}"]`;
const openCatalog = role("button", "Catálogo de equipamentos");
const dialogSelector = '[role="dialog"]';
const setFilter = (label, value) => p.evaluate(({ label, value }) => {
  const wrapper = [...document.querySelectorAll('[role="dialog"] label')].find((element) => element.firstChild?.textContent.trim() === label);
  const select = wrapper.querySelector("select");
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, value);
  select.dispatchEvent(new Event("change", { bubbles: true }));
}, { label, value });
const verifyDialog = () => p.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  const title = dialog.querySelector('[data-slot="dialog-title"]');
  return dialog.scrollWidth <= dialog.clientWidth + 1 && title.offsetWidth > 0;
});

await p.cdp("Security.setIgnoreCertificateErrors", { ignore: true });
try {
  for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true], [320, 690, true]]) {
    await p.cdp("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor: 1 });
    await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    const room = randomUUID();
    const url = `https://127.0.0.1:${port}/tools/benchmarks/inventory-browser/?authoring=1&gear=1&role=owner&room=${room}`;
    await p.goto(url, { timeout: 22000 });
    const dialogStarted = performance.now();
    await p.click(openCatalog);
    const census = await p.evaluate(() => {
      const start = performance.now();
      const rows = [...document.querySelectorAll('[role="dialog"] li article')].map((row) => ({
        name: row.querySelector("h3").textContent,
        price: row.querySelectorAll("dd")[2].textContent,
        offer: !!row.querySelector('button[aria-label^="Usar modelo:"]'),
      }));
      return { rows, censusMs: performance.now() - start };
    });
    const matched = census.rows.filter(({ price }) => price !== "Sem cálculo automatizado");
    assert.equal(census.rows.length, 18);
    assert.deepEqual(matched.map(({ price }) => Number(price.split(" ")[0])).sort((a, b) => a - b), [1, 1, 2, 3, 4, 4, 5, 6, 6, 6]);
    assert.ok(matched.every(({ offer }) => offer));
    assert.equal(census.rows.filter(({ offer }) => offer).length, 13);
    console.log(JSON.stringify({ width, dialogInteractionMs: performance.now() - dialogStarted, ...census }));
    await p.fill(role("textbox", "Buscar catálogo"), "escudo academia");
    await setFilter("Categoria", "protection");
    await setFilter("Automação", "automatic");
    await p.waitForFunction(() => document.querySelector('[role="dialog"] [role="status"]').textContent.trim() === "1 entrada");
    assert.ok(await verifyDialog());
    await p.focus('[role="dialog"] li summary');
    await p.keyboard.press("Space");
    await p.waitForFunction(() => !!document.querySelector('[role="dialog"] details[open]')?.textContent.includes("p. 221"));
    await p.screenshot({ path: `${evidence}/${width}-catalog-reference.png` });
    await p.click(role("button", "Personalizar: Escudo de academia"));
    await p.waitForSelector("#asset-name");
    assert.equal(await p.evaluate(() => document.querySelector("#asset-name").value), "Escudo de academia");
    assert.equal(await p.evaluate(() => window.inventoryFixture.writes), 0);
    await p.fill("#asset-name", "Escudo Eclipse de treino");
    const quoteStarted = performance.now();
    await p.fill("#asset-shield-rank", "2");
    await p.waitForFunction(() => document.querySelector("#asset-cost")?.value === "4");
    const quoteInteractionMs = performance.now() - quoteStarted;
    assert.deepEqual(await p.evaluate(() => {
      const banner = [...document.querySelectorAll('[role="dialog"] label')].find((label) =>
        label.textContent.includes("Custo calculado obrigatório no catálogo"));
      return [document.querySelector("#asset-cost")?.disabled, banner?.querySelector('button[role="checkbox"]')?.disabled];
    }), [true, true]);
    assert.ok(await verifyDialog());
    await p.evaluate(() => document.querySelector("#asset-shield-rank").scrollIntoView({ block: "center" }));
    await p.screenshot({ path: `${evidence}/${width}-customized-quote.png` });
    await p.click('[role="dialog"] button[type="submit"]');
    await p.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    await p.waitForFunction(() => /Escudo Eclipse de treino/.test(document.body.innerText));
    assert.deepEqual(await p.evaluate((room) => {
      const local = JSON.parse(localStorage.getItem("inventory-browser-555:" + room));
      const copied = local.assets[0];
      return [local.assets.length, copied.pointCost, copied.profile.activeDefenseBonus, copied.catalogSource, window.inventoryFixture.writes];
    }, room), [1, 4, 2, { id: "midnight-training-shield", version: 1 }, 1]);
    await p.waitForFunction(() => document.activeElement.textContent.includes("Catálogo de equipamentos"));
    await p.click(openCatalog);
    await setFilter("Categoria", "");
    await setFilter("Automação", "");
    await p.fill(role("textbox", "Buscar catálogo"), "efeito área restrito");
    await p.waitForFunction(() => document.querySelector('[role="dialog"] [role="status"]').textContent.trim() === "1 entrada");
    assert.equal(await p.evaluate(() => [...document.querySelectorAll('[role="dialog"] button')].some((button) =>
      /Usar modelo|Personalizar|Abrir editor/.test(button.textContent))), false);
    await p.fill(role("textbox", "Buscar catálogo"), "escudo academia");
    await p.waitForFunction(() => !!document.querySelector('[role="dialog"] li')?.textContent.includes("Escudo de academia"));
    await p.click('[role="dialog"] li summary');
    assert.ok(await p.evaluate(() => document.querySelector('[role="dialog"] details[open]').textContent.includes("2 PE")));
    await p.keyboard.press("Escape");
    await p.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    assert.equal(await p.evaluate(() => window.inventoryFixture.writes), 1);
    await p.reload({ timeout: 22000 });
    await p.waitForFunction(() => document.body.innerText.includes("Derivado do catálogo v1") && document.body.innerText.includes("Escudo Eclipse de treino"));
    for (const [name, kind] of [["Construir veículo de cena", "vehicle"], ["Construir base de equipe", "headquarters"]]) {
      await p.click(openCatalog);
      await p.fill(role("textbox", "Buscar catálogo"), name);
      await p.click(role("button", "Abrir editor: " + name));
      await p.waitForFunction((kind) => document.querySelector("#asset-profile-kind")?.value === kind, kind);
      assert.equal(await p.evaluate(() => window.inventoryFixture.writes), 0);
      await p.click(role("button", "Cancelar"));
      await p.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    }
    await p.click(openCatalog);
    await p.fill(role("textbox", "Buscar catálogo"), "conjunto utilitário");
    await p.click(role("button", "Ir para grupos: Conjunto utilitário"));
    await p.waitForFunction(() => document.activeElement.getAttribute("aria-label") === "Grupos de Equipamento Alternativo");
    assert.equal(await p.evaluate(() => window.inventoryFixture.writes), 0);
    console.log({ width, builderLinks: 3, sourcePageVerified: true, customizedQuote: 4, quoteInteractionMs, stableCatalogSource: true, restrictedActions: 0, inventoryWrites: 1 });
  }
} finally {
  await p.cdp("Security.setIgnoreCertificateErrors", { ignore: false });
}
