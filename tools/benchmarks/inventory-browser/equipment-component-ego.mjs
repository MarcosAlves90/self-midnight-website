// Synthetic loopback Inventory only.
const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { space, port = 19746, evidence } = equipmentComponentOptions;
if (evidence) await mkdir(evidence, { recursive: true });
const p = (await taskSpace(space)).page("p1");
const role = (r, n) => `loc=role:${r}[name="${n}"]`;
await p.cdp("Security.setIgnoreCertificateErrors", { ignore: true });
try {
  for (const [w, h, mobile] of [
    [1440, 900, false],
    [390, 844, true],
  ]) {
    await p.cdp("Emulation.setDeviceMetricsOverride", {
      width: w,
      height: h,
      deviceScaleFactor: 1,
      mobile,
    });
    await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    const url =
      "https://127.0.0.1:" +
      port +
      "/tools/benchmarks/inventory-browser/?role=owner&authoring=1&room=" +
      randomUUID();
    await p.goto(url, { timeout: 25000 });
    await p.click(role("button", "Adicionar item"));
    await p.fill("#asset-name", "Proteção sintética");
    await p.evaluate(() =>
      [...document.querySelectorAll("summary")]
        .find((x) => x.textContent.trim() === "Opções de equipamento")
        .click(),
    );
    await p.click(role("button", "Compor componente de proteção"));
    await p.fill(role("textbox", "Nome do poder"), "Proteção do cenário");
    await p.click(role("button", "Efeitos"));
    await p.click(role("button", "Adicionar efeito"));
    await p.fill(role("searchbox", "Buscar efeitos"), "Proteção");
    await p.click(role("button", "Adicionar Proteção"));
    const header = await p.evaluate(
      () =>
        [...document.querySelectorAll("dt")].find(
          (x) => x.textContent === "Custo do equipamento",
        )?.parentElement?.innerText,
    );
    assert.match(header, /1 PE/);
    assert.doesNotMatch(header, /1 PP/);
    assert.equal(await p.evaluate(() => window.inventoryFixture.writes), 0);
    if (evidence)
      await p.screenshot({ path: `${evidence}/${w}-equipment-pe.png` });
    await p.click(role("button", "Usar no rascunho"));
    await p.waitForFunction(
      () => document.querySelector("#asset-cost")?.value === "1",
      null,
      { timeout: 9000 },
    );
    await p.click(role("button", "Adicionar item"));
    await p.waitForSelector(role("button", "Editar Proteção sintética"));
    const result = await p.evaluate(() => ({
      writes: window.inventoryFixture.writes,
      quote: window.inventoryFixture.canonicalQuotes,
      powerIds: window.inventoryFixture.linkedPowerIds,
    }));
    assert.deepEqual(result, {
      writes: 1,
      quote: [{ unit: "EP", points: 1 }],
      powerIds: [],
    });
    console.log(
      JSON.stringify({
        viewport: `${w}×${h}`,
        quote: "1 PE",
        writes: result.writes,
        sheetPower: false,
      }),
    );
  }
} finally {
  await p.cdp("Security.setIgnoreCertificateErrors", { ignore: false });
}
