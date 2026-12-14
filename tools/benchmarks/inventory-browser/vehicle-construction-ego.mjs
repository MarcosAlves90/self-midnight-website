const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const evidence = "/tmp/midnight-604-ego";
await mkdir(evidence, { recursive: true });
const task = await taskSpace("Midnight 604 review QA");
const page = task.page("p1");
console.log({ space: task.id });
const role = (kind, name) => `loc=role:${kind}[name="${name}"]`;
const setSelect = (id, value) => page.evaluate(({ id, value }) => {
  const select = id === "sample"
    ? [...document.querySelectorAll('[role="dialog"] select')].find((element) => [...element.options].some((option) => option.value === "amphibious"))
    : document.getElementById(id);
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, value);
  select.dispatchEvent(new Event("change", { bubbles: true }));
}, { id, value });
const waitForQuote = (points) => page.waitForFunction((points) =>
  [...document.querySelectorAll('[role="dialog"] [role="status"]')].some((node) => node.textContent.includes("Total: " + points + " PE")) &&
    document.querySelector("#asset-cost").value === String(points), points);
const hardwareFit = () => page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  const width = dialog.getBoundingClientRect().width;
  return width <= innerWidth && dialog.scrollWidth <= dialog.clientWidth + 1;
});
await page.cdp("Security.setIgnoreCertificateErrors", { ignore: true });
try {
  for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true], [320, 690, true]]) {
    await page.cdp("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor: 1 });
    await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    const room = randomUUID();
    await page.goto(`https://127.0.0.1:19761/tools/benchmarks/inventory-browser/?authoring=1&gear=1&role=owner&room=${room}`, { timeout: 22000 });
    await page.click(role("button", "Catálogo de equipamentos"));
    await page.fill(role("textbox", "Buscar catálogo"), "Construir veículo");
    await page.click(role("button", "Abrir editor: Construir veículo de cena"));
    await page.waitForSelector("#vehicle-mode-billing");
    await page.fill("#asset-name", "Anfíbio de QA fictício");
    await setSelect("sample", "amphibious");
    await waitForQuote(6);
    assert.ok(await page.evaluate(() => document.querySelector('[role="dialog"]').innerText.includes("Natação: efeito 4, velocidade 2, 1 PE")));
    await setSelect("vehicle-mode-billing", "independent");
    await waitForQuote(9);
    await setSelect("vehicle-mode-billing", "alternate");
    await page.click(role("checkbox", "Controle remoto · usa as ações existentes"));
    await waitForQuote(7);
    assert.deepEqual(await page.evaluate(() => {
      const label = [...document.querySelectorAll('[role="dialog"] label')].find((node) => node.textContent.includes("Custo calculado do veículo estruturado"));
      return [document.querySelector("#asset-cost")?.disabled, label?.querySelector('button[role="checkbox"]')?.disabled];
    }), [true, true]);
    assert.ok(await hardwareFit());
    await page.evaluate(() => document.querySelector("#vehicle-mode-billing").scrollIntoView({ block: "center" }));
    await page.screenshot({ path: `${evidence}/${width}-structured-quote.png` });
    await page.click('[role="dialog"] button[type="submit"]');
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
    assert.deepEqual(await page.evaluate((room) => {
      const saved = JSON.parse(localStorage.getItem("inventory-browser-555:" + room)).assets;
      return [saved.length, saved[0].pointCost, saved[0].profile.construction.features,
        saved[0].profile.speed.find(({ mode }) => mode === "water").rank,
        window.inventoryFixture.writes, window.inventoryFixture.canonicalQuotes];
    }, room), [1, 7, [{ id: "remote-control", rank: 1 }], 4, 1, [{ unit: "EP", points: 7 }]]);
    await page.reload({ timeout: 22000 });
    await page.waitForFunction(() => document.body.innerText.includes("Anfíbio de QA fictício"));
    assert.equal(await page.evaluate(() => window.inventoryFixture.writes), 0);
    console.log({ width, alternate: 6, independent: 9, purchasedWater: 4, effectiveWater: 2, finalWithFeature: 7, writes: 1 });
  }
  const legacyRoom = randomUUID();
  await page.cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
  await page.goto(`https://127.0.0.1:19761/tools/benchmarks/inventory-browser/?authoring=1&gear=1&vehicleLegacy=1&role=owner&room=${legacyRoom}`, { timeout: 22000 });
  const readLegacy = () => page.evaluate(async () => {
    const response = await fetch("/api/inventory/synthetic-inventory");
    return response.json();
  });
  const legacyBefore = await readLegacy();
  assert.match(legacyBefore.inventoryItemMedia["legacy-amphibian"].imageUrl, /fixture-image.*\.jpg$/);
  await page.click(role("button", "Editar Carro Anfíbio Antigo"));
  const preview = '[role="dialog"] summary:text-is("Simular migração sem salvar")';
  await page.click(preview);
  await page.waitForFunction(() => [...document.querySelectorAll('[role="dialog"] details[open]')].some(
    (details) => details.innerText.includes("Cálculo estruturado: 7 PE")));
  await page.click(role("button", "Usar no rascunho"));
  await waitForQuote(7);
  await page.click(role("button", "Cancelar"));
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  assert.deepEqual(await page.evaluate((room) => [window.inventoryFixture.writes,
    localStorage.getItem("inventory-browser-555:" + room)], legacyRoom), [0, null]);
  await page.reload({ timeout: 22000 });
  await page.click(role("button", "Editar Carro Anfíbio Antigo"));
  await page.waitForSelector(preview);
  assert.equal(await page.evaluate(() => document.querySelector("#asset-cost").value), "10");
  assert.deepEqual(await readLegacy(), legacyBefore);
  console.log({ width: 390, legacyPreview: 7, retainedLegacyTotal: 10, mediaReferenceUnchanged: true, writes: 0 });
  await page.goto(`https://127.0.0.1:19761/tools/benchmarks/inventory-browser/?authoring=1&gear=1&registeredVehicle=1&role=owner&room=${randomUUID()}`, { timeout: 22000 });
  await page.click(role("button", "Catálogo de equipamentos"));
  await page.fill(role("textbox", "Buscar catálogo"), "Construir veículo");
  await page.click(role("button", "Abrir editor: Construir veículo de cena"));
  await page.waitForSelector("#alternate-vehicle-base");
  assert.deepEqual(await page.evaluate(() =>
    [...document.querySelector("#alternate-vehicle-base").options].map((option) => option.value)),
  ["", "fixture-private-vehicle"]);
  assert.equal(await page.evaluate(() => window.inventoryFixture.writes), 0);
  console.log({ width: 390, personalBaseAvailable: true, registeredBaseExcluded: true, writes: 0 });
} finally {
  await page.cdp("Security.setIgnoreCertificateErrors", { ignore: false });
}
