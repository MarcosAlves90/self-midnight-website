const { strict: assert } = await import("node:assert");
const { randomUUID } = await import("node:crypto");
const { mkdir } = await import("node:fs/promises");
const { port = 19759, evidence = "/tmp/midnight-602-ego" } =
  typeof lifecycleOptions === "undefined" ? {} : lifecycleOptions;
if (!Number.isSafeInteger(port) || port < 1 || port >= 65536) throw Error("Invalid loopback port");
await mkdir(evidence, { recursive: true });
const task = await taskSpace("Midnight 602 scene gear QA");
const p = task.page("p1");
console.log({ space: task.id });
const role = (type, name) => `loc=role:${type}[name="${name}"]`;
const status = (expected) => p.waitForFunction(
  (needle) => [...document.querySelectorAll('[role="status"]')].some((x) => x.textContent.includes(needle)),
  expected, { timeout: 9000 },
);
await p.cdp("Security.setIgnoreCertificateErrors", { ignore: true });
try {
  for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true], [320, 690, true]]) {
    await p.cdp("Emulation.setDeviceMetricsOverride", { width, height, mobile, deviceScaleFactor: 1 });
    await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    await p.goto(`https://127.0.0.1:${port}/tools/benchmarks/inventory-browser/?gearLifecycle=1&alternate=1&role=owner&room=${randomUUID()}`, { timeout: 22000 });
    await p.click(role("button", "Consultar estado em cena"));
    await p.waitForFunction(() => !!document.querySelector('[aria-label="Equipamentos em cena"] select option[value="synthetic-602"]'));
    await p.evaluate(() => {
      const select = document.querySelector('[aria-label="Equipamentos em cena"] select');
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, "synthetic-602");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await p.waitForFunction(() => document.querySelector('[aria-label="Equipamentos em cena"]').textContent.includes("Danificado"));
    assert.equal(await p.evaluate(() => document.querySelector('[aria-label="Equipamentos em cena"] a').getAttribute("href")), "/dashboard/mesas?mesa=synthetic-602");
    await p.evaluate(() => document.querySelector('[aria-label="Equipamentos em cena"]').scrollIntoView({ block: "center" }));
    await p.screenshot({ path: `${evidence}/${width}-inventory-state.png` });
    await p.click(role("button", "Testar reparo (Tecnologia)"));
    await p.waitForSelector('[role="dialog"]');
    assert.equal(await p.evaluate(() => document.querySelector('[role="dialog"] button[type="submit"]').disabled), true);
    await p.click(role("checkbox", "Confirmo que o tempo de reparo passou na história."));
    assert.deepEqual(await p.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      const submit = dialog.querySelector('[type="submit"]');
      submit.scrollIntoView({ block: "center" });
      const bounds = submit.getBoundingClientRect();
      return { fits: dialog.scrollWidth <= dialog.clientWidth + 1 && bounds.bottom <= innerHeight && bounds.top >= 0, enabled: !submit.disabled };
    }), { fits: true, enabled: true });
    await p.screenshot({ path: `${evidence}/${width}-repair-plan.png` });
    await p.click(role("button", "Rolar Tecnologia"));
    await status("reparo bem-sucedido");
    await p.waitForFunction(() => !document.querySelector('[aria-label="Equipamentos em cena"]').textContent.includes("Danificado"));
    assert.equal(await p.evaluate(() => window.inventoryFixture.writes), 0);
    await p.evaluate(() => {
      const row = [...document.querySelectorAll('[aria-label="Ciclo de vida de Equipment"] article')].find((article) => article.textContent.includes("Modo de treino"));
      const grant = [...row.querySelectorAll('button')].find((button) => button.textContent.includes("Colocar em mãos"));
      grant.setAttribute("data-synthetic-grant", "cast");
    });
    await p.click('[data-synthetic-grant="cast"]');
    await status("Pontos Heroicos: 0");
    await p.waitForFunction(() => document.querySelector('[aria-label="Equipamentos em cena"]').textContent.includes("Em mãos nesta cena"));
    await p.click(role("button", "Encerrar disponibilidade da cena"));
    await p.click(role("button", "Encerrar efeitos dos equipamentos"));
    await p.waitForFunction(() => !document.querySelector('[aria-label="Equipamentos em cena"]').textContent.includes("Em mãos nesta cena"));
    await status("Pontos Heroicos: 0");
    assert.equal(await p.evaluate(() => window.inventoryFixture.writes), 0);
    console.log({ width, height, repairPlanConfirmed: true, liveInventoryReconciled: true, debitOnce: true, persistedSheetWrites: 0 });
    await p.goto(`https://127.0.0.1:${port}/tools/benchmarks/inventory-browser/?gearLifecycle=1&loanOnly=1&role=owner&room=${randomUUID()}`, { timeout: 22000 });
    await p.click(role("button", "Consultar estado em cena"));
    await p.waitForFunction(() => !!document.querySelector('[aria-label="Equipamentos em cena"] select option[value="synthetic-602"]'));
    await p.evaluate(() => {
      const select = document.querySelector('[aria-label="Equipamentos em cena"] select');
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, "synthetic-602");
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await p.waitForFunction(() => document.querySelector('[aria-label="Equipamentos em cena"]').textContent.includes("Colete emprestado"));
    assert.ok(await p.evaluate(() => document.body.innerText.includes("O inventário está vazio")));
    await p.evaluate(() => document.querySelector('[aria-label="Equipamentos em cena"]').scrollIntoView({ block: "center" }));
    await p.screenshot({ path: `${evidence}/${width}-borrower-empty-inventory.png` });
    await p.click(role("button", "Encerrar disponibilidade da cena"));
    await p.click(role("button", "Encerrar efeitos dos equipamentos"));
    await p.waitForFunction(() => !document.querySelector('[aria-label="Equipamentos em cena"]').textContent.includes("Colete emprestado"));
    assert.equal(await p.evaluate(() => window.inventoryFixture.writes), 0);
    console.log({ width, deviceOnlySceneExpiry: true, visibleBorrowerWithEmptyInventory: true, persistedSheetWrites: 0 });
  }
} finally {
  await p.cdp("Security.setIgnoreCertificateErrors", { ignore: false });
}
