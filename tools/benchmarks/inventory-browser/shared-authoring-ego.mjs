// Exercises the real nested Inventory/Power Builder UI with synthetic transport.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { space, evidence, port = 19746 } = sharedAuthoringOptions;
const p = (await taskSpace(space)).page("p1");
if (evidence) await mkdir(evidence, { recursive: true });
const role = (name, text) => `loc=role:${name}[name="${text}"]`;
const compose = role("button", "Compor poder do dispositivo");
const builder = role("dialog", "Compor poder do dispositivo");
const add = role("button", "Adicionar item");
const edit = role("button", "Editar Traje sintético");
const quote = () => p.evaluate(() => ({
  writes: window.inventoryFixture.writes,
  libraryWrites: window.inventoryFixture.libraryWrites,
  quote: window.inventoryFixture.canonicalQuotes,
  ids: window.inventoryFixture.linkedPowerIds,
}));
await p.cdp("Security.setIgnoreCertificateErrors", { ignore: true });
try {
  for (const [width, height, mobile] of [[1440, 900, false], [320, 680, true], [390, 844, true], [820, 900, true]]) {
    const url = `https://127.0.0.1:${port}/tools/benchmarks/inventory-browser/?role=owner&authoring=1&room=${randomUUID()}`;
    await p.cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    await p.goto(url, { timeout: 26000 });
    await p.waitForSelector(add);
    await p.click(add, { label: "Open new Inventory item" });
    await p.fill("#asset-name", "Traje sintético");
    await p.selectOption("#asset-kind", "device");
    await p.focus(compose);
    await p.click(compose, { label: "Open shared Power Builder" });
    await p.waitForSelector(builder);
    await p.keyboard.press("Escape");
    await p.waitForFunction(() => document.activeElement?.textContent.includes("Compor poder do dispositivo"), null, { timeout: 8000 });
    assert.equal(await p.evaluate(() => document.querySelector("#asset-name")?.value), "Traje sintético");
    assert.equal((await quote()).writes, 0);
    await p.click(compose, { label: "Reopen shared Power Builder" });
    await p.waitForSelector(builder);
    const powerName = role("textbox", "Nome do poder");
    await p.fill(powerName, "Núcleo sintético");
    await p.click(role("button", "Efeitos"), { label: "Open effects step" });
    for (const label of ["Proteção", "Salto"]) {
      await p.click(role("button", "Adicionar efeito"), { label: "Open effect catalogue" });
      await p.fill(role("searchbox", "Buscar efeitos"), label);
      const effect = role("button", "Adicionar " + label);
      await p.waitForSelector(effect);
      await p.click(effect, { label: "Select synthetic effect" });
    }
    const usable = await p.evaluate(() => {
      const dialogs = [...document.querySelectorAll('[role="dialog"]')];
      const active = dialogs.at(-1);
      return !!active && active.getBoundingClientRect().width <= innerWidth + 1 &&
        document.documentElement.scrollWidth <= innerWidth + 1;
    });
    assert.equal(usable, true);
    if (evidence) await p.screenshot({ path: `${evidence}/${width}-two-effects.png` });
    await p.click(role("button", "Usar no rascunho"), { label: "Stage power without saving" });
    await p.waitForFunction(() => document.querySelector('[role="dialog"]')?.innerText.includes("Proteção, Salto"), null, { timeout: 8000 });
    const draft = await quote();
    assert.equal(draft.writes, 0);
    assert.equal(draft.libraryWrites, 0);
    if (evidence) await p.screenshot({ path: `${evidence}/${width}-inventory-preview.png` });
    await p.click(add, { label: "Commit Device and power" });
    await p.waitForSelector(edit, { timeout: 9000 });
    const receipt = await quote();
    assert.equal(receipt.writes, 1);
    assert.equal(receipt.libraryWrites, 0);
    assert.deepEqual(receipt.quote, [{ unit: "PP", points: 2 }]);
    assert.equal(receipt.ids.length, 1);
    await p.goto(url, { timeout: 18000 });
    await p.waitForSelector(edit);
    await p.click(edit, { label: "Verify linked power after reload" });
    await p.waitForFunction(() => {
      const modal = document.querySelector('[role="dialog"]');
      return modal?.innerText.includes("Núcleo sintético") && document.querySelector("#asset-cost")?.value === "2";
    }, null, { timeout: 8000 });
    console.log(JSON.stringify({ viewport: `${width}×${height}`, noOverflow: usable, cancelRestoredParent: true,
      stagedEffects: 2, writesBeforeConfirmation: 0, compositeWrites: 1, libraryWrites: 0, pricePP: 2, reload: true }));
  }
} finally {
  await p.cdp("Security.setIgnoreCertificateErrors", { ignore: false });
}
