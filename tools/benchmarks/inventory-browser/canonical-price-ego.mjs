// Local synthetic transport; this exercises the real Inventory component.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { space, evidence, port = 19745 } = canonicalPriceOptions;
const p = (await taskSpace(space)).page("p1");
if (evidence) await mkdir(evidence, { recursive: true });
const edit = 'loc=role:button[name="Editar Dispositivo sintético"]';
const apply = 'loc=role:checkbox[name="Aplicar custo calculado"]';
await p.cdp("Security.setIgnoreCertificateErrors", { ignore: true });
try {
  for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true]]) {
    const room = randomUUID();
    const url = `https://127.0.0.1:${port}/tools/benchmarks/inventory-browser/?role=owner&pricing=1&room=${room}`;
    await p.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    await p.goto(url, { timeout: 25000 });
    await p.waitForSelector(edit, { timeout: 10000 });
    await p.click(edit, { label: "Open synthetic Device" });
    await p.waitForSelector(apply, { timeout: 9000 });
    const prices = await p.evaluate(() => ({
      input: document.querySelector("#asset-cost")?.value,
      calculated: document.querySelector('[role="dialog"]')?.innerText.includes("4 PP calculados"),
      writes: window.inventoryFixture.writes,
    }));
    assert.deepEqual(prices, { input: "7", calculated: true, writes: 0 });
    if (evidence) await p.screenshot({ path: `${evidence}/${width}-legacy-preview.png` });
    await p.click(apply, { label: "Apply calculated price" });
    await p.waitForFunction(() => document.querySelector("#asset-cost")?.value === "4" &&
      document.querySelector("#asset-cost")?.disabled, null, { timeout: 5000 });
    assert.equal(await p.evaluate(() => window.inventoryFixture.writes), 0);
    if (evidence) await p.screenshot({ path: `${evidence}/${width}-selected-quote.png` });
    await p.click('loc=role:button[name="Salvar item"]', { label: "Commit verified quote" });
    await p.waitForFunction(() => window.inventoryFixture.writes === 1 &&
      window.inventoryFixture.canonicalQuotes.length === 1, null, { timeout: 8000 });
    assert.deepEqual(await p.evaluate(() => window.inventoryFixture.canonicalQuotes), [{ unit: "PP", points: 4 }]);
    await p.goto(url, { timeout: 17000 });
    await p.waitForSelector(edit);
    await p.click(edit, { label: "Verify saved Device" });
    await p.waitForSelector(apply);
    assert.equal(await p.evaluate(() => document.querySelector("#asset-cost")?.value), "4");
    console.log(JSON.stringify({ viewport: `${width}×${height}`, preservedLegacyUntilConfirmation: true,
      persistedQuote: { unit: "PP", points: 4 }, oneCanonicalWrite: true, reload: true, synthetic: true }));
  }
} finally {
  await p.cdp("Security.setIgnoreCertificateErrors", { ignore: false });
}
